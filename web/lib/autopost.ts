// The website's own posting worker. The database timer (pg_cron, every 5 minutes) calls /api/autopost; this file does the work
// with the owner's Composio key: Instagram Reels at their slot (create the container, then publish on the next tick once
// Instagram has processed it), the seed comment, YouTube going public with its comment, the daily YouTube uploads, and
// storage clean-up once a video is live everywhere. Every step is idempotent and locked, so a video never posts twice.
import { callRpc } from './db';
import { liveConfig } from './config';
import { composioKey, execute, proxy, stageFile, ComposioError } from './composio';

type Doc = { id: string; data: any };
const MIN = 60_000;
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v ? Number(v) : NaN);

/** Find the first value for `key` anywhere in a tool result (results nest data.data.…). */
function deep(o: any, key: string, depth = 0): any {
  if (!o || typeof o !== 'object' || depth > 5) return undefined;
  if (o[key] !== undefined && typeof o[key] !== 'object') return o[key];
  for (const v of Object.values(o)) { const r = deep(v, key, depth + 1); if (r !== undefined) return r; }
  return undefined;
}

const put = (collection: string, id: string, data: Record<string, unknown>) => callRpc('night_bot_write', { p_collection: collection, p_id: id, p_data: data, p_merge: true });
const log = (msg: string, level = 'info') => callRpc('night_bot_log', { p_level: level, p_msg: `website: ${msg}` }).catch(() => undefined);
const pacificDay = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
const londonHour = (t: number) => Number(new Date(t).toLocaleString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hour12: false }));

async function deleteStorage(url: string): Promise<boolean> {
  const cfg = liveConfig(); if (!cfg) return false;
  const m = /\/storage\/v1\/object\/public\/videos\/(.+)$/.exec(url); if (!m) return false;
  const res = await fetch(`${cfg.url}/storage/v1/object/videos`, {
    method: 'DELETE', headers: { apikey: cfg.anonKey, Authorization: `Bearer ${cfg.anonKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: [decodeURIComponent(m[1])] }), signal: AbortSignal.timeout(15_000),
  });
  return res.ok;
}

export interface TickResult { ok: boolean; skipped?: string; did: string[]; errors: string[] }

export async function runAutopost(now = Date.now()): Promise<TickResult> {
  const did: string[] = [], errors: string[] = [];
  const key = await composioKey();
  if (!key) return { ok: true, skipped: 'no Composio key saved yet', did, errors };
  const raw = await callRpc<Record<string, Doc[]>>('night_read', { p_collections: ['vault', 'settings', 'posts'], p_limit: 2000 });
  const settings = raw.settings?.find((d) => d.id === 'main')?.data ?? {};
  const ap = settings.autopost ?? {};
  if (!ap.enabled) return { ok: true, skipped: 'website posting is off', did, errors };
  if (settings.paused) return { ok: true, skipped: 'posting is paused', did, errors };
  const igOn = settings.platforms?.instagram !== false && ap.instagram?.accountId && ap.instagram?.igUserId;
  const ytOn = settings.platforms?.youtube !== false && ap.youtube?.accountId;
  const vault = (raw.vault ?? []).filter((d) => d.data && typeof d.data === 'object').sort((a, b) => num(a.data.slotAt) - num(b.data.slotAt));
  const posts = new Map((raw.posts ?? []).map((d) => [d.id, d.data] as const));
  const fail = async (v: Doc, step: string, e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e);
    errors.push(`${v.id} ${step}: ${msg}`);
    await put('vault', v.id, { autopost: { ...(v.data.autopost ?? {}), lockAt: 0, lastError: `${step}: ${msg}`.slice(0, 300), errors: (v.data.autopost?.errors ?? 0) + 1 } });
    await log(`${v.id} ${step} failed: ${msg}`, 'warn');
  };

  // 1. Instagram: due videos (slot passed, full file ready). At most two per tick.
  const due = vault.filter((v) => v.data.status === 'scheduled' && !v.data.hold && num(v.data.slotAt) <= now && v.data.finalUrl && !v.data.platforms?.instagram?.url);
  for (const v of due.slice(0, 2)) {
    const a = v.data.autopost ?? {};
    if (a.lockAt && now - a.lockAt < 4 * MIN) continue;
    if (!igOn) {
      // Instagram is off or not connected: let YouTube carry the post
      await put('vault', v.id, { status: 'published', autopost: { ...a, igSkipped: true } });
      did.push(`${v.id} marked published (Instagram off)`); continue;
    }
    await put('vault', v.id, { autopost: { ...a, lockAt: now } });
    const ig = ap.instagram;
    try {
      if (!a.igContainer || now - (a.igContainerAt ?? 0) > 40 * MIN) {
        const r = await execute(key, 'INSTAGRAM_POST_IG_USER_MEDIA', ig.accountId, {
          ig_user_id: ig.igUserId, media_type: 'REELS', video_url: v.data.finalUrl, caption: v.data.instagram?.caption ?? v.data.title ?? '',
          share_to_feed: true, ...(v.data.instagram?.thumbOffsetMs ? { thumb_offset: v.data.instagram.thumbOffsetMs } : {}),
        });
        const cid = String(deep(r, 'id') ?? '');
        if (!cid) throw new ComposioError('Instagram did not return a container id');
        await put('vault', v.id, { autopost: { ...a, igContainer: cid, igContainerAt: now, lockAt: 0 } });
        did.push(`${v.id} Instagram upload started`); await log(`${v.id} Instagram upload started`);
        continue;
      }
      let mediaId = '';
      try {
        mediaId = String(deep(await execute(key, 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', ig.accountId, { ig_user_id: ig.igUserId, creation_id: a.igContainer }), 'id') ?? '');
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        if (/not ready|not finished|in progress|not available|9007|2207027/i.test(m)) { await put('vault', v.id, { autopost: { ...a, lockAt: 0 } }); did.push(`${v.id} Instagram still processing`); continue; }
        throw e;
      }
      if (!mediaId) throw new ComposioError('Instagram did not return a media id');
      let url = '';
      try { url = String(deep(await execute(key, 'INSTAGRAM_GET_IG_MEDIA', ig.accountId, { ig_media_id: mediaId, fields: 'permalink' }), 'permalink') ?? ''); } catch { /* link is optional */ }
      if (v.data.seedComment) { try { await execute(key, 'INSTAGRAM_POST_IG_MEDIA_COMMENTS', ig.accountId, { ig_media_id: mediaId, message: v.data.seedComment }); } catch (e) { errors.push(`${v.id} seed comment: ${(e as Error).message}`); } }
      const igRec = { id: mediaId, url, status: 'published', postedAt: now };
      const prev = posts.get(v.id) ?? {};
      await put('posts', v.id, {
        title: v.data.youtubeMeta?.title ?? v.data.title ?? v.id, postedAt: now, videoUrl: v.data.previewUrl, posterUrl: v.data.posterUrl,
        platforms: { ...(prev.platforms ?? {}), ...(v.data.platforms ?? {}), instagram: igRec },
      });
      await put('vault', v.id, { status: 'published', platforms: { ...(v.data.platforms ?? {}), instagram: igRec }, autopost: { ...a, lockAt: 0, igMedia: mediaId, postedAt: now } });
      if (v.data.series) await put('series', 'current', v.data.series).catch(() => undefined);
      did.push(`${v.id} posted to Instagram ${url}`); await log(`${v.id} posted to Instagram ${url}`);
    } catch (e) { await fail(v, 'instagram', e); }
  }

  // 2. YouTube goes public at the slot (it is uploaded ahead as private with publishAt), then gets its seed comment.
  if (ytOn) {
    const ready = vault.filter((v) => num(v.data.slotAt) <= now && v.data.platforms?.youtube?.id && !v.data.autopost?.ytDone && v.data.status !== 'failed');
    for (const v of ready.slice(0, 2)) {
      const y = v.data.platforms.youtube;
      try {
        const st = await proxy(key, ap.youtube.accountId, 'GET', `https://www.googleapis.com/youtube/v3/videos?part=status&id=${encodeURIComponent(y.id)}`);
        const privacy = st?.items?.[0]?.status?.privacyStatus;
        if (privacy && privacy !== 'public') await execute(key, 'YOUTUBE_UPDATE_VIDEO', ap.youtube.accountId, { video_id: y.id, privacy_status: 'public' });
        if (v.data.seedComment) {
          try { await proxy(key, ap.youtube.accountId, 'POST', 'https://www.googleapis.com/youtube/v3/commentThreads?part=snippet', { snippet: { videoId: y.id, topLevelComment: { snippet: { textOriginal: v.data.seedComment } } } }); }
          catch (e) { errors.push(`${v.id} youtube comment: ${(e as Error).message}`); }
        }
        const ytRec = { ...y, status: 'public', url: y.url ?? `https://youtube.com/shorts/${y.id}` };
        const prev = posts.get(v.id) ?? {};
        await put('posts', v.id, { platforms: { ...(prev.platforms ?? {}), youtube: ytRec } });
        await put('vault', v.id, { platforms: { ...(v.data.platforms ?? {}), youtube: ytRec }, autopost: { ...(v.data.autopost ?? {}), ytDone: true } });
        if (!igOn && v.data.status === 'scheduled') await put('vault', v.id, { status: 'published' });
        did.push(`${v.id} live on YouTube`); await log(`${v.id} live on YouTube`);
      } catch (e) {
        if (e instanceof ComposioError && e.quota) { errors.push(`${v.id} youtube: quota`); break; }
        await fail(v, 'youtube', e);
      }
    }

    // 3. YouTube uploads: one per tick from 08:00 UK until the shared daily quota runs out (it resets at midnight Pacific).
    const today = pacificDay(now);
    if (londonHour(now) >= 8 && ap.ytBlockedDay !== today) {
      const next = vault.find((v) => ['scheduled', 'published'].includes(v.data.status) && v.data.finalUrl && !v.data.platforms?.youtube?.id && num(v.data.slotAt) < now + 12 * 86_400_000
        && !(v.data.autopost?.ytLockAt && now - v.data.autopost.ytLockAt < 15 * MIN));
      if (next) {
        const a = next.data.autopost ?? {}, meta = next.data.youtubeMeta ?? {};
        await put('vault', next.id, { autopost: { ...a, ytLockAt: now } });
        try {
          const s3key = await stageFile(key, next.data.finalUrl, `${next.id}.mp4`, 'video/mp4', 'youtube', 'YOUTUBE_MULTIPART_UPLOAD_VIDEO');
          const r = await execute(key, 'YOUTUBE_MULTIPART_UPLOAD_VIDEO', ap.youtube.accountId, {
            title: String(meta.title ?? next.id).slice(0, 100), description: meta.description ?? '', tags: meta.tags ?? [], categoryId: meta.categoryId ?? '24',
            privacyStatus: 'private', videoFile: { name: `${next.id}.mp4`, mimetype: 'video/mp4', s3key },
          });
          const vid = String(r?.video?.id ?? deep(r, 'id') ?? '');
          if (!vid) throw new ComposioError('YouTube did not return a video id');
          const slot = num(next.data.slotAt);
          let rec: Record<string, unknown> = { id: vid, url: `https://youtube.com/shorts/${vid}` };
          if (slot > now + 15 * MIN) {
            const publishAt = new Date(slot).toISOString().replace(/\.\d{3}Z$/, 'Z');
            await proxy(key, ap.youtube.accountId, 'PUT', 'https://www.googleapis.com/youtube/v3/videos?part=status', { id: vid, status: { privacyStatus: 'private', publishAt, selfDeclaredMadeForKids: false } });
            rec = { ...rec, status: 'scheduled', publishAt };
          } else {
            await execute(key, 'YOUTUBE_UPDATE_VIDEO', ap.youtube.accountId, { video_id: vid, privacy_status: 'public' });
            rec = { ...rec, status: 'public' };
          }
          await put('vault', next.id, { platforms: { ...(next.data.platforms ?? {}), youtube: rec }, autopost: { ...a, ytLockAt: 0 } });
          did.push(`${next.id} uploaded to YouTube (${rec.status})`); await log(`${next.id} uploaded to YouTube (${rec.status})`);
        } catch (e) {
          if (e instanceof ComposioError && (e.quota || /quota|exceeded|upload limit/i.test(e.message))) {
            await put('settings', 'main', { autopost: { ...ap, ytBlockedDay: today } });
            await put('vault', next.id, { autopost: { ...a, ytLockAt: 0 } });
            did.push('YouTube daily limit reached; uploads resume tomorrow'); await log('YouTube daily limit reached; uploads resume tomorrow');
          } else await fail(next, 'youtube upload', e);
        }
      }
    }
  }

  // 4. Storage: once a video is live on both platforms, its full file is no longer needed (the preview stays).
  const finished = vault.filter((v) => v.data.status === 'published' && v.data.finalUrl && (v.data.platforms?.instagram?.url || !igOn) && (v.data.platforms?.youtube?.status === 'public' || v.data.autopost?.ytDone || !ytOn));
  for (const v of finished.slice(0, 3)) {
    if (await deleteStorage(v.data.finalUrl)) {
      // when the full file was also the preview, the posted page links to Instagram / YouTube instead
      const shared = v.data.previewUrl === v.data.finalUrl;
      await put('vault', v.id, { finalUrl: null, fullFileDeleted: true, ...(shared ? { previewUrl: null } : {}) });
      if (shared) await put('posts', v.id, { videoUrl: null }).catch(() => undefined);
      did.push(`${v.id} full file removed from storage`);
    }
  }

  await put('health', 'website', { lastRun: now, did, errors: errors.slice(0, 5) }).catch(() => undefined);
  return { ok: errors.length === 0, did, errors };
}
