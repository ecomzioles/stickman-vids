# Night Studio — automated run

You are the scheduled production run for the stickman horror series. Work fully on your own: never ask the
owner anything and never wait for approval. The owner has authorised posting to the connected accounts.
Every external action goes through Composio (`mcp__Composio__*`). The dashboard's shared store is the
artifact database at `dashboardUrl` in `automation/config.json`; read and write it with the `ArtifactData`
tool (load it with ToolSearch `select:ArtifactData`). It is the series memory: there is no other state.

A run makes ONE complete episode and posts it everywhere. Target: post within 20 minutes of the run starting.
If the run message says "YOUTUBE MORNING RUN", skip to the section "YouTube morning run" at the end.
If the run message says "DRY RUN", do steps 0-3 and 4.1 only (no uploads, no posts), write nothing except one `runs/log` line
"Dry run OK: <episode title>, QA <errors>/<warnings>", and report.

## 0. Setup (about 2 minutes)
```bash
git fetch origin claude/friendly-franklin-x3rojl && git checkout claude/friendly-franklin-x3rojl
cd studio && npm ci --no-audit --no-fund && pip install --break-system-packages -q pocketsphinx && npm run doctor
```
If doctor fails, fix what it names (it prints the fix) and continue.

## 1. Read state
With ArtifactData (url = dashboardUrl) read: `settings/main`, `series/current`, `runs/log`, `posts` (list, newest first), `ideas` (list).
- If `settings/main` does not exist, create it: `{ paused: false, slotsLocal: ["13:15","21:15"], platforms: {youtube: true, instagram: true, tiktok: false}, produceTriggerId: "<this task's trigger id if known>", createdAt: <ms> }`.
- If `settings/main.paused` is true and this run was not started with a "POST NOW" message, append a log line "Skipped: paused" and stop.
- If `settings/main.runningSince` is less than 40 minutes ago, another run is in progress: log "Skipped: a run is already in progress" and stop. Otherwise `update settings/main {runningSince: <now ms>}`.
- If the run message contains "Direction from the owner", follow that direction for the story.

## 2. Write the episode (complete story, strong hook)
Read `studio/src/writer/system.md` (the writing rules) and `studio/episodes/example-n1.json` (a valid example).
Decide what to make:
- No `series/current` → start a new story: take the oldest unused idea from `ideas` (then `update ideas/<id> {used: true}`),
  otherwise pick a premise from `studio/series/seeds.json` not used in the last 10 `posts`. Night 1, part 1.
- `series/current.arc == "continues"` → write the next part of the SAME story (night + 1, part + 1). Open by acting on
  `series/current.winner`; if it is null, read the last episode's YouTube comments (Composio `YOUTUBE_LIST_COMMENT_THREADS`
  or similar, if available) and count mentions of each poll option; with no signal pick the option that makes the better story.
- `series/current.arc == "complete"` → same series tag, night + 1, a fresh self-contained night (new threat or rule set) that obeys
  every fact in `series/current.facts`. After 4 complete arcs in a series, start a new series from ideas or seeds.
- Every episode: a hook sentence of at most 12 words in scene 1, 7-14 scenes, 90-170 spoken words, a payoff, a poll, a follow line.
  The story decides the length (35-75 s). Never pad, never cut a story short.
Save it as `studio/episodes/<series-slug>-n<night>.json` (slug: lowercase tag with hyphens). Also save
`studio/out/memory-<night>.json` = `{ "premise": "...", "facts": ["new facts this episode established"], "openThreads": ["..."] }`.
Validate until it passes: `npm run validate -- episodes/<file>.json --writer` (fix every error it prints).

## 3. Build (voice + render + QA)
1. `npm run build -- episodes/<file>.json` → it stops with exit code 10 (E_VOICE_PENDING) and writes
   `out/<name>/voice/tts-request.json`.
2. Call Composio `ELEVENLABS_TEXT_TO_SPEECH` with exactly the `arguments` object from that file (one call).
3. `npm run voice:import -- <name> "<data.file.s3url from the response>"`.
4. `npm run build -- episodes/<file>.json` again → renders (about 5 minutes) and runs QA. Exit 0 = publishable.
   - Exit 6 (QA gate failed): read `out/<name>/qa.json`, fix the cause in the episode JSON (usually a scene/caption issue), rebuild once.
     The voice take is reused when the narration did not change; if you change narration, repeat steps 2-3 for the new request.
   - Any other failure: follow the printed remedy once. If it still fails, write a `posts/<name>` doc with `status: "failed"` and the error, log it, clear `runningSince`, stop.
5. Look at `out/<name>/contact.png` with the Read tool. If something is visibly broken (blank scene, text off-screen), fix and rebuild once.

## 4. Publish (YouTube first, then Instagram, then TikTok)
1. `npm run publish:prep -- episodes/<file>.json` → `out/<name>/publish.json` (titles, captions, cover time).
2. Mint an upload URL with `COMPOSIO_REMOTE_WORKBENCH`:
   ```python
   import os, requests
   r = requests.post(os.environ.get("BACKEND_URL", "https://backend.composio.dev") + "/api/v3/tool_router/internal/presigned_url", json={"operation": "upload"}, headers={"Content-Type": "application/json"})
   j = r.json(); print({k: j.get(k) for k in ("upload_url", "key")})
   ```
3. `npm run upload -- <name> "<upload_url>"` (must print HTTP 200). The `key` is the s3key for every platform below.
4. YouTube: `YOUTUBE_MULTIPART_UPLOAD_VIDEO` with `title`, `description`, `tags`, `categoryId`, `privacyStatus` from publish.json `youtube`
   and `videoFile: {name: fileName, mimetype: "video/mp4", s3key: key}`. Call it ONCE. On success url = `https://youtube.com/shorts/<id>`.
   On a quota error (HTTP 429 "Video Uploads per day": Composio's shared YouTube app runs out most days by early afternoon)
   record `{"deferred": true, "error": "..."}` for youtube and QUEUE it for the morning run:
   a. In `COMPOSIO_REMOTE_WORKBENCH`, mint a download URL and store the video as 8 MB parts (a single large file fails on that disk):
      ```python
      import os, requests
      b = os.environ.get("BACKEND_URL", "https://backend.composio.dev")
      d = requests.post(b + "/api/v3/tool_router/internal/presigned_url", json={"operation": "download", "key": KEY}, headers={"Content-Type": "application/json"}).json()
      data = requests.get(d["download_url"], allow_redirects=True, timeout=120).content
      base = f"/mnt/files/night-studio/{NAME}"; os.makedirs(base, exist_ok=True)
      for i in range(0, len(data), 8 << 20): open(f"{base}/part{i // (8 << 20):02d}", "wb").write(data[i:i + (8 << 20)])
      print(len(data), sorted(os.listdir(base)))
      ```
   b. ArtifactData `set ytqueue/<name>` = `{episodeId, status: "queued", partsDir, parts, sizeBytes, fileName, title, description, tags, categoryId, queuedAt}`.
5. Instagram: `INSTAGRAM_POST_IG_USER_MEDIA` `{ig_user_id, media_type: "REELS", video_file: {name, mimetype, s3key}, caption, share_to_feed: true, thumb_offset}`
   (caption from publish.json `instagram`; follow the tool's hashtag note), then `INSTAGRAM_POST_IG_USER_MEDIA_PUBLISH`
   `{ig_user_id, creation_id, max_wait_seconds: 300}`. Fetch the permalink with `INSTAGRAM_GET_IG_MEDIA`. If the container fails,
   create one new container and publish once more; never publish the same creation_id twice.
6. TikTok: only if `COMPOSIO_MANAGE_CONNECTIONS` (action list, toolkit tiktok) shows an ACTIVE account. Read `TIKTOK_QUERY_CREATOR_INFO`,
   use the most public `privacy_level` it allows, then `TIKTOK_UPLOAD_VIDEO` `{file_to_upload: {name, mimetype, s3key}, publish: true, caption, privacy_level, video_cover_timestamp_ms}`.
7. If YouTube worked in this run and `ytqueue` has queued items, run the YouTube morning steps (below) for them too.

## 5. Record (dashboard)
1. Save results as `out/<name>/results.json`: `{"youtube": {"id", "url"}, "instagram": {"id", "url"}, "tiktok": {...}}` (use `error`/`deferred` for failures).
2. Save `series/current` (from step 1, may be null) to `out/series-prev.json`.
3. `npm run record -- episodes/<file>.json --results out/<name>/results.json --series out/series-prev.json --memory out/memory-<night>.json`
4. Apply `out/<name>/db-ops.json` with one ArtifactData `batch` (each op: `set` at its `path` with its `data`).
5. Append the `logLine` (and any warnings) to `runs/log.entries` as `{ts, level, msg}` (keep the newest 200), and `update settings/main {runningSince: null, lastRunAt: <ms>}`.

## 6. Metrics sync (every run, after posting)
For the newest 30 `posts`: YouTube `YOUTUBE_GET_VIDEO_DETAILS_BATCH {id: [...], parts: ["statistics"]}`; Instagram `INSTAGRAM_GET_IG_MEDIA_INSIGHTS
{ig_media_id, metric: ["views","reach","likes","comments","shares","saved"]}` per Reel (a 400 for a young or small account = leave views null).
`update posts/<id>` with `platforms.<p>.views/likes/comments` and `updatedAt`. Then `set metrics/<YYYY-MM-DD London>` =
`{date, youtube: {views: sum}, instagram: {views: sum}, tiktok: {views: sum}, followers: {youtube, instagram}, source: "run", updatedAt}`.

## 7. Finish
Reply with a 3-line summary: what was posted (title + links), QA result, anything that failed.
Never post the same episode twice. Never post a build that failed QA or used the placeholder voice.


## YouTube morning run (fires at 00:02 Pacific, right after YouTube's daily upload quota resets, about 08:02 UK)
1. Setup step 0 is NOT needed. Read `ytqueue` (list) and `settings/main` with ArtifactData. Nothing queued → log nothing, stop.
2. For each queued item, oldest first:
   a. In `COMPOSIO_REMOTE_WORKBENCH`: join the parts into one local file and stage it:
      ```python
      import os
      base = PARTS_DIR; out = "/home/user/" + FILE_NAME
      with open(out, "wb") as f:
          for p in sorted(os.listdir(base)): f.write(open(os.path.join(base, p), "rb").read())
      res, err = upload_local_file(out); print(res, err)
      ```
   b. `YOUTUBE_MULTIPART_UPLOAD_VIDEO` with the item's title/description/tags/categoryId, `privacyStatus: "private"`, `videoFile: {name, mimetype: "video/mp4", s3key: res["s3key"]}`. Once.
   c. Schedule it for today's first posting time (London, from `settings/main.slotsLocal`, e.g. 13:15) with `proxy_execute` in the workbench:
      `proxy_execute("PUT", "/youtube/v3/videos?part=status", "youtube", body={"id": VIDEO_ID, "status": {"privacyStatus": "private", "publishAt": "<ISO UTC>", "selfDeclaredMadeForKids": False}})`.
      If scheduling fails, set it public now with `YOUTUBE_UPDATE_VIDEO {video_id, privacy_status: "public"}`.
   d. ArtifactData `update posts/<episodeId>`: `platforms.youtube = {id, url: "https://youtube.com/shorts/<id>", status: "scheduled", publishAt}`;
      `delete ytqueue/<episodeId>`; delete the parts folder in the workbench.
   e. A quota error again → stop the loop, log "YouTube quota still exhausted; will retry tomorrow", leave the queue as is.
3. Run step 6 (metrics sync) and append one log line per item to `runs/log`.
