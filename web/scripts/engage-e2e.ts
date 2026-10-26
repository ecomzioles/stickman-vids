// Run: npx tsx scripts/engage-e2e.ts   (fake Supabase + fake Composio + fake Gemini on localhost; nothing real is posted)
import http from 'node:http';
const PORT = 4556, B = `http://localhost:${PORT}`;
process.env.SUPABASE_URL = B; process.env.DASHBOARD_TOKEN = 'tok'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.COMPOSIO_BASE_URL = B; process.env.GEMINI_BASE_URL = B;
const T = Date.UTC(2026, 9, 25, 10, 0);
const store: Record<string, Record<string, any>> = {
  settings: { main: { autopost: { enabled: true, instagram: { accountId: 'ca_ig', igUserId: '123', userId: 'hushfloor' }, youtube: { accountId: 'ca_yt', userId: 'hushfloor', label: 'Rot (UC88L96f8BJKZm8wHMi6x_LQ)' } }, replyLimits: { perHour: 20, perDay: 120 } } },
  posts: { 'hf-a': { publishedAt: T - 3600_000, platforms: { instagram: { id: 'IG1' }, youtube: { id: 'YT1' } } } },
  vault: { 'hf-a': { title: 'The bell', arcTag: 'THE BELL', part: 1, seedComment: 'RING or RUN? Pick one below. Part 2 tonight at 18:15.' } },
  comments: { instagram_old: { text: 'old one', status: 'auto_replied' } }, health: {}, polls: {}, actions: {}, metrics: {},
};
let locked = false; const replies: string[] = []; const logs: string[] = []; let geminiCalls = 0;
const body = (req: http.IncomingMessage) => new Promise<any>(r => { let d = ''; req.on('data', c => d += c); req.on('end', () => { try { r(JSON.parse(d || '{}')); } catch { r({}); } }); });
const send = (res: http.ServerResponse, code: number, o: unknown) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
http.createServer(async (req, res) => {
  const u = new URL(req.url!, B);
  if (u.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = u.pathname.split('/').pop(), b = await body(req);
    if (b.p_token !== 'tok') return send(res, 401, { message: 'not authorised' });
    if (fn === 'night_read') return send(res, 200, Object.fromEntries((b.p_collections as string[]).map(c => [c, Object.entries(store[c] ?? {}).map(([id, data]) => ({ id, data }))])));
    if (fn === 'night_bot_write') { const c = store[b.p_collection] ??= {}; c[b.p_id] = b.p_merge === false ? b.p_data : { ...(c[b.p_id] ?? {}), ...b.p_data }; return send(res, 200, { ok: true }); }
    if (fn === 'night_bot_log') { logs.push(b.p_msg); return send(res, 200, null); }
    if (fn === 'night_bot_lock') { if (locked) return send(res, 200, false); locked = true; return send(res, 200, true); }
    if (fn === 'night_bot_unlock') { locked = false; return send(res, 200, null); }
    if (fn === 'night_secret_get') return send(res, 200, b.p_key === 'composio_api_key' ? 'ck_test' : b.p_key === 'gemini_api_key' ? 'g_test' : null);
  }
  if (u.pathname.includes(':generateContent')) {
    geminiCalls++; const b = await body(req); const prompt: string = b.contents[0].parts[0].text;
    if (prompt.includes('DMS: ')) {
      const dms = JSON.parse(prompt.split('DMS: ')[1]).map((d: any) => ({ conv: d.conv, kind: 'chat', reply: 'ngl he barely made it 💀 part 2 tho', idea: null }));
      return send(res, 200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ items: dms }) }] } }] });
    }
    const items = JSON.parse(prompt.split('COMMENTS: ')[1]).map((c: any) => (
      c.text.includes('follow me') ? { id: c.id, label: 'self_promo', vote: null, reply: null }
      : c.text.includes('hurt myself') ? { id: c.id, label: 'sensitive', vote: null, reply: 'We hear you.' }
      : c.text.includes('you should do') ? { id: c.id, label: 'idea', vote: null, reply: 'ooh noted 👀', idea: 'A haunted ice cream truck that only drives at 3 AM.' }
      : c.text.toLowerCase().includes('ring') ? { id: c.id, label: 'poll_vote', vote: 'a', reply: 'Ring it, then. The bell remembers who pulls the rope. Part 2 tonight at 18:15. https://spam.link #tag' }
      : { id: c.id, label: 'praise', vote: null, reply: 'Glad the candles got you.' }));
    return send(res, 200, { candidates: [{ content: { parts: [{ text: JSON.stringify({ items }) }] } }] });
  }
  if (u.pathname === '/api/v3.1/tools/execute/proxy') return send(res, 200, { status: 200, data: { username: 'mmbrainrot' } });
  const m = /^\/api\/v3\.1\/tools\/execute\/(\w+)$/.exec(u.pathname);
  if (m) {
    const b = await body(req), a = b.arguments; const ok = (data: unknown) => send(res, 200, { successful: true, error: null, data });
    switch (m[1]) {
      case 'YOUTUBE_GET_VIDEO_DETAILS_BATCH': return ok({ items: [{ id: 'YT1', statistics: { viewCount: '50', likeCount: '5', commentCount: '2' } }] });
      case 'INSTAGRAM_GET_IG_MEDIA_INSIGHTS': return ok({ data: [{ name: 'views', values: [{ value: 400 }] }, { name: 'likes', values: [{ value: 20 }] }, { name: 'comments', values: [{ value: 4 }] }] });
      case 'INSTAGRAM_GET_IG_MEDIA_COMMENTS': return ok({ data: [
        { id: 'old', text: 'old one', username: 'x' },
        { id: 'c1', text: 'RING IT', username: 'amy', timestamp: '2026-10-25T09:00:00+0000' },
        { id: 'c2', text: 'follow me for free followers', username: 'bot', timestamp: '2026-10-25T09:01:00+0000' },
        { id: 'c3', text: 'Our reply', username: 'mmbrainrot', timestamp: '2026-10-25T09:02:00+0000' },
        { id: 'c4', text: 'i want to hurt myself', username: 'sam', timestamp: '2026-10-25T09:03:00+0000' },
        { id: 'c5', text: 'you should do one about a haunted ice cream truck', username: 'lee', timestamp: '2026-10-25T09:03:30+0000' }] });
      case 'YOUTUBE_LIST_COMMENT_THREADS2': return ok({ items: [
        { id: 't1', snippet: { topLevelComment: { id: 't1', snippet: { textOriginal: 'the candles part was so creepy', authorDisplayName: '@kai', authorChannelId: { value: 'UCkai' }, publishedAt: '2026-10-25T09:04:00Z' } } } },
        { id: 't2', snippet: { topLevelComment: { id: 't2', snippet: { textOriginal: 'Pick one below', authorDisplayName: '@Rot', authorChannelId: { value: 'UC88L96f8BJKZm8wHMi6x_LQ' }, publishedAt: '2026-10-25T09:05:00Z' } } } }] });
      case 'INSTAGRAM_POST_IG_COMMENT_REPLIES': replies.push(`ig ${a.ig_comment_id}: ${a.message}`); return ok({ id: 'r1' });
      case 'INSTAGRAM_LIST_ALL_CONVERSATIONS': return ok({ data: [{ id: 'conv1', updated_time: new Date(Date.now() - 60_000).toISOString(), participants: { data: [] } }, { id: 'conv-old', updated_time: '2026-01-01T00:00:00+0000' }] });
      case 'INSTAGRAM_LIST_ALL_MESSAGES': return ok({ data: a.conversation_id === 'conv1' ? [{ id: 'm2', from: { id: 'u77', username: 'zoe' }, message: 'LOL WTH how did he escape' }, { id: 'm1', from: { id: '1784', username: 'mmbrainrot' }, message: 'hi' }] : [] });
      case 'INSTAGRAM_SEND_TEXT_MESSAGE': replies.push(`dm ${a.recipient_id}: ${a.text}`); return ok({ message_id: 'x' });
      case 'YOUTUBE_CREATE_COMMENT_REPLY': replies.push(`yt ${a.parentId}: ${a.textOriginal}`); return ok({ id: 'r2' });
    }
  }
  send(res, 404, { error: { message: 'no route ' + u.pathname } });
}).listen(PORT, async () => {
  const { runEngage } = await import('../lib/engage');
  let fails = 0; const check = (name: string, ok: boolean, info = '') => { console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + info}`); if (!ok) fails++; };
  const r = await runEngage(T);
  console.log(JSON.stringify(r));
  check('stats written', store.metrics && Object.values(store.metrics).some((m: any) => m.totals?.views === 450), JSON.stringify(store.metrics));
  check('post counts merged', store.posts['hf-a'].platforms.instagram.views === 400 && store.posts['hf-a'].platforms.youtube.views === 50 && store.posts['hf-a'].platforms.instagram.id === 'IG1');
  check('replied to the poll vote on Instagram', replies.some(x => x.startsWith('ig c1:')), replies.join(' | '));
  check('reply has no link or hashtag', replies.every(x => !/https?:|#/.test(x)), replies.join(' | '));
  check('replied on YouTube to a viewer', replies.some(x => x.startsWith('yt t1:')));
  check('never replies to ourselves', !replies.some(x => x.includes('c3') || x.includes('t2')) && !store.comments.instagram_c3 && !store.comments.youtube_t2);
  check('spam not answered', !replies.some(x => x.includes('c2')) && store.comments.instagram_c2?.status === 'spam');
  check('sensitive goes to Needs me', !replies.some(x => x.includes('c4')) && store.comments.instagram_c4?.status === 'needs_me');
  check('already-seen comment skipped', !replies.some(x => x.includes('old')));
  check('poll vote counted', store.polls['hf-a']?.votes?.a === 1);
  check('reply actions recorded', Object.keys(store.actions).length === 3);
  const n = replies.length; await runEngage(T + 600_000);
  check('second run answers nothing twice', replies.length === n, replies.join(' | '));
  check('stats only hourly', geminiCalls === 2, String(geminiCalls));
  check('DM answered once in their tone', replies.filter(x => x.startsWith('dm u77:')).length === 1 && store.dms?.conv1?.status === 'replied', replies.join(' | '));
  check('old DM threads left alone', !store.dms?.['conv-old']);
  check('comment idea saved for the writer', store.ideas?.['c-instagram_c5']?.text?.includes('ice cream') && store.ideas['c-instagram_c5'].status === 'new', JSON.stringify(store.ideas));
  console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
});
