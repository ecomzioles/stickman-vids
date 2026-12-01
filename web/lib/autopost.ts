// The website's own posting worker. The database timer (pg_cron, every 5 minutes) calls /api/autopost; this file does the work
// with the owner's Composio key: Instagram Reels at their slot (create the container, then publish on the next tick once
// Instagram has processed it), the seed comment, YouTube going public with its comment, the daily YouTube uploads, and
// storage clean-up once a video is live everywhere. Every step is idempotent and locked, so a video never posts twice.
import { factoryCall } from './factory';
import { callRpc } from './db';
import { composioKey, execute as exec, proxy, stageFile, ComposioError } from './composio';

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
  // files on the GitHub 'vault-media' release cost nothing to keep: count them as cleaned up
  if (isGithubAsset(url)) return true;
  // storage is locked to the factory gateway (anonymous deletes are switched off)
  const m = /\/storage\/v1\/object\/public\/videos\/(.+)$/.exec(url); if (!m) return false;
  try { await factoryCall('delete', { paths: [decodeURIComponent(m[1])] }); return true; } catch { return false; }
}

const isGithubAsset = (url: string) => /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/download\//.test(url);

/** 404 means the master has not been staged yet. That is a wait, not a failed upload. */
async function fileReady(url: string): Promise<'ready' | 'missing' | 'unknown'> {
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: AbortSignal.timeout(12_000) });
    if (r.status === 404 || r.status === 403) return 'missing';
    if (r.ok) return 'ready';
    return 'unknown';
  } catch { return 'unknown'; }
}
const notStagedYet = (msg: string) => /404|not found|could not download|no such/i.test(msg);

/** Instagram's fetcher wants the file itself: a GitHub release link answers with a redirect to a short-lived signed
 *  address, so hand Instagram that address (it fetches the video within seconds of the container call). */
async function directUrl(url: string): Promise<string> {
  if (!isGithubAsset(url)) return url;
  try {
    const r = await fetch(url, { method: 'HEAD', redirect: 'manual' });
    return r.headers.get('location') || url;
  } catch { return url; }
}

/** every post carries hashtags, even one made without a prepared caption */
const withTags = (c: string) => (/#\w/.test(c) ? c : `${c}\n\n#horror #scarystories #creepy #stickman #horrorstory #animation #storytime #fyp #reels #explore`.trim()).slice(0, 2200);

export interface TickResult { ok: boolean; skipped?: string; did: string[]; errors: string[] }

export async function runAutopost(now = Date.now()): Promise<TickResult> {
  // one run at a time (the timer and a "Check now" press can overlap); the lock expires by itself after 58 s
  const got = await callRpc<boolean>('night_bot_lock', { p_name: 'autopost', p_ttl_ms: 58_000 });
  if (!got) return { ok: true, skipped: 'another check is already running', did: [], errors: [] };
  try { return await runTick(now); } finally { await callRpc('night_bot_unlock', { p_name: 'autopost' }).catch(() => undefined); }
}

async function runTick(now: number): Promise<TickResult> {
  const did: string[] = [], errors: string[] = [];
  const key = await composioKey();
  if (!key) return { ok: true, skipped: 'no Composio key saved yet', did, errors };
  const raw = await callRpc<Record<string, Doc[]>>('night_read', { p_collections: ['vault', 'settings', 'posts'], p_limit: 2000 });
  const settings = raw.settings?.find((d) => d.id === 'main')?.data ?? {};
  const ap = settings.autopost ?? {};
  if (!ap.enabled) return { ok: true, skipped: 'website posting is off', did, errors };
  if (settings.paused) return { ok: true, skipped: 'posting is paused', did, errors };
  // every tool call goes out with the owning account's Composio user id
  const userOf = (ca: string) => [ap.instagram, ap.youtube, ap.tiktok].find((x: any) => x?.accountId === ca)?.userId ?? 'hushfloor';
  const execute = (k: string, slug: string, ca: string, args: Record<string, unknown>) => exec(k, slug, ca, args, userOf(ca));
  const igOn = settings.platforms?.instagram !== false && ap.instagram?.accountId && ap.instagram?.igUserId;
  const ttOn = settings.platforms?.tiktok !== false && ap.tiktok?.accountId;
  const ytOn = settings.platforms?.youtube !== false && ap.youtube?.accountId;
  const vault = (raw.vault ?? []).filter((d) => d.data && typeof d.data === 'object').sort((a, b) => num(a.data.slotAt) - num(b.data.slotAt));
  const posts = new Map<string, any>((raw.posts ?? []).map((d) => [d.id, d.data] as const));
  // posted records get the same live-copy treatment: platforms merge, never overwrite
  const savePost = async (id: string, patch: Record<string, any>) => {
    const prev = posts.get(id) ?? {};
    const next = { ...patch, ...(patch.platforms ? { platforms: { ...(prev.platforms ?? {}), ...patch.platforms } } : {}) };
    posts.set(id, { ...prev, ...next });
    await put('posts', id, next);
  };
  // one live copy per video: every write merges into it first, so a later step never writes back stale fields
  const save = async (v: Doc, patch: Record<string, any>) => {
    const next: Record<string, any> = { ...patch };
    if (patch.autopost) next.autopost = { ...(v.data.autopost ?? {}), ...patch.autopost };
    if (patch.platforms) next.platforms = { ...(v.data.platforms ?? {}), ...patch.platforms };
    v.data = { ...v.data, ...next };
    await put('vault', v.id, next);
  };
  const fail = async (v: Doc, step: string, e: unknown) => {
    const msg = e instanceof Error ? e.message : String(e);
    errors.push(`${v.id} ${step}: ${msg}`);
    await save(v, { autopost: { lockAt: 0, ytLockAt: step.startsWith('youtube') ? Date.now() : v.data.autopost?.ytLockAt, lastError: `${step}: ${msg}`.slice(0, 300), errors: (v.data.autopost?.errors ?? 0) + 1, ...(step === 'youtube upload' ? { ytErrors: (v.data.autopost?.ytErrors ?? 0) + 1 } : {}) } });
    await log(`${v.id} ${step} failed: ${msg}`, 'warn');
  };

  // 1. Instagram: due videos (slot passed, full file ready). At most two per tick.
  const due = vault.filter((v) => v.data.status === 'scheduled' && !v.data.hold && num(v.data.slotAt) <= now && v.data.finalUrl && !v.data.platforms?.instagram?.url);
  for (const v of due.slice(0, 2)) {
    const a = v.data.autopost ?? {};
    if (a.lockAt && now - a.lockAt < 4 * MIN) continue;
    if (!igOn) {
      // Instagram is off or not connected: let YouTube carry the post
      await save(v, { status: 'published', autopost: { igSkipped: true } });
      did.push(`${v.id} marked published (Instagram off)`); continue;
    }
    await save(v, { autopost: { lockAt: now } });
    const ig = ap.instagram;
    try {
      if (!a.igContainer || now - (a.igContainerAt ?? 0) > 40 * MIN) {
        const r = await execute(key, 'INSTAGRAM_POST_IG_USER_MEDIA', ig.accountId, {
          ig_user_id: ig.igUserId, media_type: 'REELS', video_url: await directUrl(v.data.finalUrl), caption: withTags(v.data.instagram?.caption ?? v.data.title ?? ''),
          share_to_feed: true, ...(v.data.instagram?.thumbOffsetMs ? { thumb_offset: v.data.instagram.thumbOffsetMs } : {}),
        });
        const cid = String(deep(r, 'id') ?? '');
        if (!cid) throw new ComposioError('Instagram did not return a container id');
        await save(v, { autopost: { igContainer: cid, igContainerAt: now, lockAt: 0 } });
        did.push(`${v.id} Instagram upload started`); await log(`${v.id} Instagram upload started`);
        continue;
      }
      // Instagram processes a Reel for 30-120 s; publish only once the container is FINISHED
      const st = await execute(key, 'INSTAGRAM_GET_POST_STATUS', ig.accountId, { creation_id: a.igContainer }).catch(() => null);
      const code = String(deep(st, 'status_code') ?? deep(st, 'status') ?? '');
      if (/IN_PROGRESS|PUBLISHED/.test(code) && !/FINISHED/.test(code)) {
        if (code === 'PUBLISHED') throw new ComposioError('container already published; check Instagram');
        await save(v, { autopost: { lockAt: 0 } }); did.push(`${v.id} Instagram still processing`); continue;
      }
      if (/ERROR|EXPIRED/.test(code)) {
        await save(v, { autopost: { lockAt: 0, igContainer: null, lastError: `Instagram could not process the video (${code}); retrying` } });
        errors.push(`${v.id} Instagram processing ${code}; a new upload starts next check`); continue;
      }
      let mediaId = '';
      try {
        mediaId = String(deep(await execute(key, 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH', ig.accountId, { ig_user_id: ig.igUserId, creation_id: a.igContainer, max_wait_seconds: 20 }), 'id') ?? '');
      } catch (e) {
        const m = e instanceof Error ? e.message : String(e);
        if (/not ready|not finished|in progress|not available|9007|2207027/i.test(m)) { await save(v, { autopost: { lockAt: 0 } }); did.push(`${v.id} Instagram still processing`); continue; }
        throw e;
      }
      if (!mediaId) throw new ComposioError('Instagram did not return a media id');
      let url = '';
      try { url = String(deep(await execute(key, 'INSTAGRAM_GET_IG_MEDIA', ig.accountId, { ig_media_id: mediaId, fields: 'permalink' }), 'permalink') ?? ''); } catch { /* link is optional */ }
      if (v.data.seedComment) { try { await execute(key, 'INSTAGRAM_POST_IG_MEDIA_COMMENTS', ig.accountId, { ig_media_id: mediaId, message: v.data.seedComment }); } catch (e) { errors.push(`${v.id} seed comment: ${(e as Error).message}`); } }
      const igRec = { id: mediaId, url, status: 'published', postedAt: now };
      await savePost(v.id, {
        title: v.data.youtubeMeta?.title ?? v.data.title ?? v.id, postedAt: now, videoUrl: v.data.previewUrl, posterUrl: v.data.posterUrl,
        platforms: { ...(v.data.platforms ?? {}), instagram: igRec },
      });
      await save(v, { status: 'published', platforms: { instagram: igRec }, autopost: { lockAt: 0, igMedia: mediaId, postedAt: now } });
      if (v.data.series) await put('series', 'current', v.data.series).catch(() => undefined);
      did.push(`${v.id} posted to Instagram ${url}`); await log(`${v.id} posted to Instagram ${url}`);
    } catch (e) { await fail(v, 'instagram', e); }
  }

  // 2. YouTube goes public at the slot (it is uploaded ahead as private with publishAt), then gets its seed comment.
  if (ytOn) {
    const ready = vault.filter((v) => num(v.data.slotAt) <= now && !v.data.hold && v.data.platforms?.youtube?.id && !v.data.autopost?.ytDone && v.data.status !== 'failed');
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
        await savePost(v.id, { platforms: { youtube: ytRec } });
        await save(v, { platforms: { youtube: ytRec }, autopost: { ytDone: true } });
        if (!igOn && v.data.status === 'scheduled') await save(v, { status: 'published' });
        did.push(`${v.id} live on YouTube`); await log(`${v.id} live on YouTube`);
      } catch (e) {
        if (e instanceof ComposioError && e.quota) { errors.push(`${v.id} youtube: quota`); break; }
        await fail(v, 'youtube', e);
      }
    }

    // 3. YouTube uploads: one per tick from 08:00 UK until the shared daily quota runs out (it resets at midnight Pacific).
    const today = pacificDay(now);
    if (londonHour(now) >= 8 && ap.ytBlockedDay !== today) {
      const next = vault.find((v) => ['scheduled', 'published'].includes(v.data.status) && !v.data.hold && (v.data.autopost?.ytErrors ?? 0) < 3 && v.data.finalUrl && !v.data.platforms?.youtube?.id && num(v.data.slotAt) < now + 12 * 86_400_000
        && !(v.data.autopost?.ytLockAt && now - v.data.autopost.ytLockAt < 15 * MIN));
      if (next) {
        const ready = await fileReady(String(next.data.finalUrl));
        if (ready === 'missing') {
          await save(next, { autopost: { ytLockAt: 0, lastError: 'youtube upload: file is not in storage yet' } });
          did.push(`${next.id} YouTube waiting until the file is in storage`);
        } else {
        const a = next.data.autopost ?? {}, meta = next.data.youtubeMeta ?? {};
        await save(next, { autopost: { ytLockAt: now } });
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
          await save(next, { platforms: { youtube: rec }, autopost: { ytLockAt: 0 } });
          did.push(`${next.id} uploaded to YouTube (${rec.status})`); await log(`${next.id} uploaded to YouTube (${rec.status})`);
        } catch (e) {
          if (e instanceof ComposioError && (e.quota || /quota|exceeded|upload limit/i.test(e.message))) {
            await put('settings', 'main', { autopost: { ...ap, ytBlockedDay: today } });
            await save(next, { autopost: { ytLockAt: 0 } });
            did.push('YouTube daily limit reached; uploads resume tomorrow'); await log('YouTube daily limit reached; uploads resume tomorrow');
          } else if (notStagedYet(e instanceof Error ? e.message : String(e))) {
            await save(next, { autopost: { ytLockAt: 0, lastError: 'youtube upload: file is not in storage yet' } });
            did.push(`${next.id} YouTube file was not ready; not counting it as a failure`);
          } else await fail(next, 'youtube upload', e);
        }
        }
      }
    }
  }

  // 3b. TikTok: upload the full file at the slot and post it (privacy as TikTok allows this connection), then confirm.
  if (ttOn) {
    const tt = ap.tiktok;
    const live = vault.filter((v) => ['scheduled', 'published'].includes(v.data.status) && !v.data.hold && num(v.data.slotAt) <= now && num(v.data.slotAt) > now - 3 * 86_400_000
      && !v.data.platforms?.tiktok?.done && (v.data.autopost?.ttErrors ?? 0) < 3);
    for (const v of live.slice(0, 1)) {
      const rec = v.data.platforms?.tiktok;
      try {
        if (rec?.publishId) {
          const st = await execute(key, 'TIKTOK_FETCH_PUBLISH_STATUS', tt.accountId, { publish_id: rec.publishId });
          const code = String(deep(st, 'status') ?? '');
          if (/PUBLISH_COMPLETE|SEND_TO_USER_INBOX/.test(code)) {
            const postId = deep(st, 'publicaly_available_post_id') ?? deep(st, 'post_id');
            const done = { ...rec, id: postId ? String(postId) : rec?.id, done: true, status: code === 'PUBLISH_COMPLETE' ? 'published' : 'inbox', postId: postId ? String(postId) : undefined, postedAt: now, url: postId ? `https://www.tiktok.com/@hush_floor/video/${postId}` : rec?.url };
            await save(v, { platforms: { tiktok: done }, autopost: { ttDone: true, ttPostedAt: now } });
            await savePost(v.id, { platforms: { tiktok: done } }).catch(() => undefined);
            did.push(`${v.id} live on TikTok (${done.status})`); await log(`${v.id} live on TikTok (${done.status}, ${tt.privacy})`);
          } else if (/FAILED/.test(code)) {
            await save(v, { platforms: { tiktok: null }, autopost: { ttErrors: (v.data.autopost?.ttErrors ?? 0) + 1, lastError: `tiktok: ${JSON.stringify(st).slice(0, 200)}` } });
            errors.push(`${v.id} TikTok failed; retrying next check`);
          } else did.push(`${v.id} TikTok still processing`);
          continue;
        }
        if (!v.data.finalUrl) continue;
        const ready = await fileReady(String(v.data.finalUrl));
        if (ready === 'missing') { did.push(`${v.id} TikTok waiting until the file is in storage`); continue; }
        const s3key = await stageFile(key, v.data.finalUrl, `${v.id}.mp4`, 'video/mp4', 'tiktok', 'TIKTOK_UPLOAD_VIDEO');
        const caption = String(v.data.tiktok?.caption ?? v.data.instagram?.caption ?? v.data.title ?? '').replace(/#reels\b|#explore\b|#shorts\b/gi, '').replace(/\s+/g, ' ').trim().slice(0, 2200);
        const r = await execute(key, 'TIKTOK_UPLOAD_VIDEO', tt.accountId, {
          file_to_upload: { name: `${v.id}.mp4`, mimetype: 'video/mp4', s3key }, caption, publish: true, privacy_level: tt.privacy ?? 'SELF_ONLY',
          ...(v.data.instagram?.thumbOffsetMs ? { video_cover_timestamp_ms: v.data.instagram.thumbOffsetMs } : {}),
        });
        const publishId = String(deep(r, 'publish_id') ?? '');
        if (!publishId) throw new ComposioError('TikTok did not return a publish id');
        await save(v, { platforms: { tiktok: { publishId, status: 'processing', privacy: tt.privacy ?? 'SELF_ONLY' } } });
        did.push(`${v.id} TikTok upload started`); await log(`${v.id} TikTok upload started`);
      } catch (e) {
        await save(v, { autopost: { ttErrors: (v.data.autopost?.ttErrors ?? 0) + 1, lastError: `tiktok: ${(e as Error).message}`.slice(0, 300) } });
        errors.push(`${v.id} tiktok: ${(e as Error).message}`);
      }
    }
  }

  // 4. Storage: once a video is live on both platforms, its full file is no longer needed (the preview stays).
  const finished = vault.filter((v) => v.data.status === 'published' && v.data.finalUrl && (v.data.platforms?.instagram?.url || !igOn) && (v.data.platforms?.youtube?.status === 'public' || v.data.autopost?.ytDone || !ytOn) && (!ttOn || v.data.platforms?.tiktok?.done || (v.data.autopost?.ttErrors ?? 0) >= 3));
  for (const v of finished.slice(0, 3)) {
    if (await deleteStorage(v.data.finalUrl)) {
      // when the full file was also the preview, the posted page links to Instagram / YouTube instead
      const shared = v.data.previewUrl === v.data.finalUrl;
      await save(v, { finalUrl: null, fullFileDeleted: true, ...(shared ? { previewUrl: null } : {}) });
      if (shared) await savePost(v.id, { videoUrl: null }).catch(() => undefined);
      did.push(`${v.id} full file removed from storage`);
    }
  }

  await put('health', 'website', { lastRun: now, did, errors: errors.slice(0, 5) }).catch(() => undefined);
  return { ok: errors.length === 0, did, errors };
}
