// Run: npx tsx scripts/autopost-e2e.ts   (fake Supabase + fake Composio on localhost; no real posts)
// End-to-end test of the website posting worker against a fake Supabase + fake Composio (same HTTP shapes).
import http from 'node:http';
const PORT = 4555, B = `http://localhost:${PORT}`;
process.env.SUPABASE_URL = B; process.env.DASHBOARD_TOKEN = 'tok'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.COMPOSIO_BASE_URL = B;
const T = Date.UTC(2026, 9, 25, 10, 0); // 10:00 UK (after the YouTube window opens)
const store: Record<string, Record<string, any>> = {
  settings: { main: { platforms: { instagram: true, youtube: true }, autopost: { enabled: true, instagram: { accountId: 'ca_ig', igUserId: '123', userId: 'hushfloor' }, youtube: { accountId: 'ca_yt', userId: 'hushfloor' }, tiktok: { accountId: 'ca_tt', userId: 'hushfloor', privacy: 'PUBLIC_TO_EVERYONE' } } } },
  vault: {
    'hf-a': { status: 'scheduled', slotAt: T - 60_000, finalUrl: `${B}/storage/v1/object/public/videos/p/hf-a/post.mp4`, previewUrl: `${B}/storage/v1/object/public/videos/p/hf-a/post.mp4`, instagram: { caption: 'Cap A #horror', thumbOffsetMs: 1200 }, seedComment: 'OPEN or HIDE?', youtubeMeta: { title: 'A' }, platforms: { youtube: { id: 'YT1', status: 'scheduled' } } },
    'hf-b': { status: 'scheduled', slotAt: T + 2 * 86_400_000, finalUrl: `${B}/storage/v1/object/public/videos/p/hf-b/post.mp4`, youtubeMeta: { title: 'B', description: 'd', tags: ['x'], categoryId: '24' } },
    'hf-held': { status: 'scheduled', hold: true, slotAt: T - 60_000, finalUrl: `${B}/x.mp4` },
  },
  posts: {}, health: {}, series: {},
};
let locked = false; let ytQuota = false; let igError = false;
const calls: string[] = []; let missingUser = 0; let ttStatus = 0; let statusCalls = 0; const logs: string[] = []; const deleted: string[] = [];
const body = (req: http.IncomingMessage) => new Promise<any>(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch { r({}); } }); });
const send = (res: http.ServerResponse, code: number, o: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
http.createServer(async (req, res) => {
  const u = new URL(req.url!, B);
  if (u.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = u.pathname.split('/').pop(), b = await body(req);
    if (b.p_token !== 'tok') return send(res, 401, { message: 'not authorised' });
    if (fn === 'night_read') return send(res, 200, Object.fromEntries((b.p_collections as string[]).map(c => [c, Object.entries(store[c] ?? {}).map(([id, data]) => ({ id, data }))])));
    if (fn === 'night_bot_write') { const c = store[b.p_collection] ??= {}; c[b.p_id] = { ...(c[b.p_id] ?? {}), ...b.p_data }; return send(res, 200, { ok: true }); }
    if (fn === 'night_bot_log') { logs.push(b.p_msg); return send(res, 200, null); }
    if (fn === 'night_bot_lock') { if (locked) return send(res, 200, false); locked = true; return send(res, 200, true); }
    if (fn === 'night_bot_unlock') { locked = false; return send(res, 200, null); }
    if (fn === 'night_secret_get') return send(res, 200, b.p_key === 'composio_api_key' ? 'ck_test' : 'k');
  }
  if (u.pathname === '/functions/v1/factory') { const b = await body(req); if (req.headers['x-factory-key'] !== 'k') return send(res, 401, { error: 'not authorised' }); if (b.action === 'delete') { deleted.push(...b.paths); return send(res, 200, { ok: true }); } return send(res, 400, { error: 'unknown action' }); }
  if (u.pathname.startsWith('/storage/v1/object/public/')) { res.writeHead(200, { 'content-type': 'video/mp4' }); return res.end(Buffer.alloc(2048, 7)); }
  if (u.pathname.startsWith('/put/')) { await body(req); res.writeHead(200); return res.end(); }
  if (req.headers['x-api-key'] !== 'ck_test') return send(res, 401, { error: { message: 'bad key' } });
  if (u.pathname === '/api/v3.1/files/upload/request') { const b = await body(req); calls.push(`stage ${b.toolkit_slug}/${b.tool_slug} ${b.filename} md5=${String(b.md5).length}`); return send(res, 200, { key: 'k1', new_presigned_url: `${B}/put/k1` }); }
  if (u.pathname === '/api/v3.1/tools/execute/proxy') {
    const b = await body(req); calls.push(`proxy ${b.method} ${b.endpoint} ${b.connected_account_id}`);
    if (b.method === 'GET') return send(res, 200, { status: 200, data: { items: [{ status: { privacyStatus: 'private' } }] } });
    return send(res, 200, { status: 200, data: {} });
  }
  const m = /^\/api\/v3\.1\/tools\/execute\/(\w+)$/.exec(u.pathname);
  if (m) {
    const b = await body(req), a = b.arguments; if (b.user_id !== 'hushfloor') missingUser++; calls.push(`${m[1]} ${b.connected_account_id} ${JSON.stringify(a).slice(0, 400)}`);
    const ok = (data: unknown) => send(res, 200, { successful: true, error: null, data });
    switch (m[1]) {
      case 'INSTAGRAM_POST_IG_USER_MEDIA': return ok({ id: 'C1' });
      case 'INSTAGRAM_GET_POST_STATUS': statusCalls++; return ok({ id: 'C1', status_code: igError ? 'ERROR' : statusCalls < 2 ? 'IN_PROGRESS' : 'FINISHED' });
      case 'INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH': return ok({ id: 'M1' });
      case 'INSTAGRAM_GET_IG_MEDIA': return ok({ permalink: 'https://www.instagram.com/reel/TEST/' });
      case 'INSTAGRAM_POST_IG_MEDIA_COMMENTS': return ok({ id: 'cm1' });
      case 'TIKTOK_UPLOAD_VIDEO': return a.file_to_upload?.s3key === 'k1' && a.publish === true ? ok({ publish_id: 'v_pub_1' }) : send(res, 200, { successful: false, error: 'bad args', data: {} });
      case 'TIKTOK_FETCH_PUBLISH_STATUS': ttStatus++; return ok({ status: ttStatus < 2 ? 'PROCESSING_UPLOAD' : 'PUBLISH_COMPLETE', publicaly_available_post_id: ['7300000000000000001'] });
      case 'YOUTUBE_UPDATE_VIDEO': return ok({ id: a.video_id, status: { privacyStatus: a.privacy_status } });
      case 'YOUTUBE_MULTIPART_UPLOAD_VIDEO': if (ytQuota) return send(res, 200, { successful: false, error: 'YouTube upload quota exceeded: The user has exceeded the number of videos they may upload.', data: {} }); return a.videoFile?.s3key === 'k1' ? ok({ video: { id: 'YT2' } }) : send(res, 200, { successful: false, error: 'bad s3key', data: {} });
    }
  }
  send(res, 404, { error: { message: 'no route ' + u.pathname } });
}).listen(PORT, async () => {
  const { runAutopost } = await import('../lib/autopost');
  for (const [i, dt] of [0, 5, 10, 15, 20].entries()) {
    const r = await runAutopost(T + dt * 60_000);
    console.log(`tick ${i + 1} (+${dt} min):`, JSON.stringify({ did: r.did, errors: r.errors, skipped: r.skipped }));
  }
  const a = store.vault['hf-a'], b2 = store.vault['hf-b'];
  const check = (name: string, cond: boolean) => console.log((cond ? 'PASS ' : 'FAIL ') + name);
  check('hf-a published on Instagram', a.status === 'published' && a.platforms?.instagram?.url === 'https://www.instagram.com/reel/TEST/');
  check('hf-a container made once', calls.filter(c => c.startsWith('INSTAGRAM_POST_IG_USER_MEDIA ')).length === 1);
  check('hf-a published once', calls.filter(c => c.startsWith('INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH')).length === 1);
  check('seed comment posted', calls.some(c => c.startsWith('INSTAGRAM_POST_IG_MEDIA_COMMENTS') && c.includes('OPEN or HIDE?')));
  check('caption and thumb sent', calls.some(c => c.includes('"caption":"Cap A #horror"') && c.includes('"thumb_offset":1200')));
  check('YouTube made public + comment', a.autopost?.ytDone === true && calls.some(c => c.startsWith('YOUTUBE_UPDATE_VIDEO') && c.includes('YT1')) && calls.some(c => c.includes('commentThreads')));
  check('posts/hf-a has both platforms', !!store.posts['hf-a']?.platforms?.instagram && store.posts['hf-a']?.platforms?.youtube?.status === 'public');
  check('hf-b uploaded to YouTube and scheduled', b2.platforms?.youtube?.id === 'YT2' && b2.platforms.youtube.status === 'scheduled' && calls.some(c => c.includes('PUT https://www.googleapis.com/youtube/v3/videos?part=status')));
  check('held video untouched', !store.vault['hf-held'].platforms && !store.vault['hf-held'].autopost);
  check('hf-a full file removed after both', deleted.some(d => d.endsWith('hf-a/post.mp4')) && a.finalUrl === null && a.previewUrl === null);
  check('TikTok posted publicly with the caption', store.vault['hf-a'].platforms?.tiktok?.done === true && store.vault['hf-a'].platforms.tiktok.status === 'published' && calls.some(c => c.startsWith('TIKTOK_UPLOAD_VIDEO') && c.includes('PUBLIC_TO_EVERYONE') && c.includes('Cap A')));
  check('every tool call carried the user id', missingUser === 0);
  check('health written', typeof store.health.website?.lastRun === 'number');
  // overlap: two runs at once -> only one does work
  const [r1, r2] = await Promise.all([runAutopost(T + 30 * 60_000), runAutopost(T + 30 * 60_000)]);
  check('overlapping runs: one is skipped', [r1, r2].some(r => r.skipped === 'another check is already running'));
  // quota: a new video with no YouTube copy hits the daily limit -> blocked for today, no retry storm
  store.vault['hf-c'] = { status: 'scheduled', slotAt: T + 86_400_000, finalUrl: `${B}/storage/v1/object/public/videos/p/hf-c/post.mp4`, youtubeMeta: { title: 'C' } };
  ytQuota = true; await runAutopost(T + 35 * 60_000); const before = calls.length; await runAutopost(T + 40 * 60_000);
  check('YouTube quota stops uploads for the day', store.settings.main.autopost.ytBlockedDay === new Date(T).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' }) && !calls.slice(before).some(c => c.startsWith('YOUTUBE_MULTIPART')));
  // Instagram processing error -> container reset, re-upload next check
  store.vault['hf-d'] = { status: 'scheduled', slotAt: T + 40 * 60_000, finalUrl: `${B}/storage/v1/object/public/videos/p/hf-d/post.mp4`, instagram: { caption: 'D' } };
  igError = true; await runAutopost(T + 45 * 60_000); await runAutopost(T + 50 * 60_000);
  check('Instagram processing error resets the upload', store.vault['hf-d'].autopost?.igContainer === null && store.vault['hf-d'].status === 'scheduled');
  igError = false; await runAutopost(T + 55 * 60_000); statusCalls = 5; await runAutopost(T + 60 * 60_000);
  check('…and the retry posts it', store.vault['hf-d'].status === 'published');
  // paused: nothing happens
  store.settings.main.paused = true; const b3 = calls.length; const rp = await runAutopost(T + 70 * 60_000);
  check('paused = nothing posts', rp.skipped === 'posting is paused' && calls.length === b3);
  console.log('log lines:', logs.length, '|', logs.slice(0, 6).join(' | '));
  process.exit(0);
});
