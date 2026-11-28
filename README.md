<p align="center"><img src="docs/img/banner.svg" alt="HUSHFLOOR — stories after midnight" width="100%"></p>

<h3 align="center">A horror channel that runs itself.</h3>

<p align="center">
  Two-part stickman horror stories: written, voiced, animated, checked and posted every day.<br>
  No editor, no voice actor, no one pressing upload.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/running%20cost-%C2%A30%20%2F%20month-E9A23B?style=flat-square" alt="£0 a month">
  <img src="https://img.shields.io/badge/new%20videos-4%20every%20night-2A2A30?style=flat-square" alt="4 new videos every night">
  <img src="https://img.shields.io/badge/voice-Kokoro%20(open%20source)-2A2A30?style=flat-square" alt="Kokoro voice">
  <img src="https://img.shields.io/badge/posts%20to-Instagram%20%C2%B7%20YouTube-2A2A30?style=flat-square" alt="Instagram and YouTube">
  <img src="https://img.shields.io/badge/Mac%20app-.dmg-2A2A30?style=flat-square&logo=apple&logoColor=white" alt="Mac app">
</p>

<p align="center">
  <a href="https://github.com/ecomzioles/stickman-vids/releases/latest/download/HUSHFLOOR.dmg"><img src="https://img.shields.io/badge/Download%20for%20Mac-HUSHFLOOR.dmg-E9A23B?style=for-the-badge&logo=apple&logoColor=white" alt="Download HUSHFLOOR for Mac" height="44"></a>
</p>

<p align="center">
  <a href="#-the-videos">The videos</a> ·
  <a href="#-how-a-video-is-made">How it works</a> ·
  <a href="#-the-dashboard">Dashboard</a> ·
  <a href="#-mac-app">Mac app</a> ·
  <a href="#-what-it-costs">Cost</a> ·
  <a href="#-under-the-hood">Under the hood</a>
</p>

<br>

## 🎬 The videos

Every story comes in two parts. **Part 1** sets up the dread and ends on a choice. Viewers vote in the comments,
and **Part 2** follows that choice to the payoff and one last image you remember. Each video is 90–110 seconds, 1080×1920,
with a calm narrator, word-by-word captions, a night-time clock, sound design and a different colour look per story.

<table>
  <tr>
    <td align="center" width="16%"><img src="docs/img/hf-082.jpg" alt=""><br><sub><b>The Babysitter</b><br>"The television turned itself on at one."</sub></td>
    <td align="center" width="16%"><img src="docs/img/hf-086.jpg" alt=""><br><sub><b>The Bell</b><br>"The church bell rang thirteen times at one."</sub></td>
    <td align="center" width="16%"><img src="docs/img/hf-088.jpg" alt=""><br><sub><b>The Back Seat</b><br>"There is someone in your back seat."</sub></td>
    <td align="center" width="16%"><img src="docs/img/hf-090.jpg" alt=""><br><sub><b>The Basement</b><br>"The door was nailed shut from this side."</sub></td>
    <td align="center" width="16%"><img src="docs/img/hf-092.jpg" alt=""><br><sub><b>Grandma's House</b><br>"Her rocking chair rocks every night at one."</sub></td>
    <td align="center" width="16%"><img src="docs/img/hf-096.jpg" alt=""><br><sub><b>The Campsite</b><br>"Four of you went camping at Hollow Lake."</sub></td>
  </tr>
</table>

<details>
<summary><b>See an episode frame by frame</b></summary>
<br>
<p><b>Night Ward:</b> "Bed four has been empty for eleven years."</p>
<img src="docs/img/strip-hf-084.jpg" width="100%" alt="Frames from Night Ward">
<p><b>The Dare:</b> "The dare was one night in Mercy House."</p>
<img src="docs/img/strip-hf-098.jpg" width="100%" alt="Frames from The Dare">
<p><b>Every 3 seconds of one episode</b> (the quality checker's contact sheet):</p>
<img src="docs/img/contact-hf-092.jpg" width="100%" alt="Contact sheet">
</details>

<br>

## ⚙️ How a video is made

```mermaid
flowchart LR
  A["Nightly run<br/>GitHub Actions, 2 AM"] --> B["Gemini writes<br/>a two-part story"]
  B --> C{"Story checker"}
  C -- "fix and retry" --> B
  C -- "passes" --> D["Kokoro voice"]
  D --> E["Remotion render<br/>+ sound design"]
  E --> F{"30+ quality checks"}
  F -- "passes" --> G["Locked upload"]
  G --> H["Scheduled into<br/>a free slot"]
  H --> I["Website posts it<br/>Instagram + YouTube"]
  I --> J["Replies to comments<br/>+ counts the votes"]
```

| | Step | What happens |
|---|---|---|
| 1 | **Write** | Google Gemini writes the story as a script the renderer understands: scenes, characters, clock times, sound cues, camera moves and the poll. A strict editor pass then fixes anything that doesn't make sense. |
| 2 | **Check** | The studio's story checker enforces the rules: a hook of 9 words or fewer, a clock that never runs backwards, explained time jumps, 14–18 scenes, pacing, no filler lines. Anything that fails goes back to the writer with the exact problems. |
| 3 | **Voice** | [Kokoro](https://github.com/thewh1teagle/kokoro-onnx), an open-source voice model, reads it on the render server. One narrator, always the same voice. |
| 4 | **Animate** | Remotion draws every frame: the stickman rig, 40+ scene types (wards, attics, back seats, churches, lighthouses, forests), phone screens, captions, camera moves, flickers and glitches. ffmpeg mixes the voice with room tone and sound effects. |
| 5 | **Verify** | 30+ automatic checks: loudness, black frames, caption timing, readable text, missing sounds. A video that fails never posts. |
| 6 | **Post** | At each slot the website posts the Reel and the YouTube Short, adds the first comment, then answers new comments in the channel's voice. |

**Every night is different.** The writer gets a new setting (about 70: a ski lift at night, a sleeper train, a storm drain),
a new story shape (16: time loops, 999 calls, doppelgangers, cursed objects, a twist about *you*) and a new hook style (8),
and may not reuse anything from its last 12 stories. You can steer it, or ban themes, from the dashboard.

| When | What | Where |
|---|---|---|
| Every night, about 2 AM UK | 4 new videos written, voiced, rendered, checked and scheduled | GitHub Actions |
| Every 5 minutes | Anything due is posted | Website + database timer |
| Every 10 minutes | New comments answered, poll votes counted | Website |
| Every hour | Stats refreshed and a self-check run (problems show as a banner) | Website + database |

<br>

## 🖥️ The dashboard

A private control room: live numbers, the queue, every video ready to watch, comments, votes and the health of every engine.

<p align="center"><img src="docs/img/dash-ov.jpg" width="100%" alt="Overview"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/img/dash-fac.jpg" alt="Daily videos"><br><b>Daily videos</b><br><sub>The robot writer's settings, story direction, Story Lab (ban themes, see what each story used) and the next 4 days of slots.</sub></td>
    <td width="50%"><img src="docs/img/dash-sys.jpg" alt="System"><br><b>System</b><br><sub>Posting, replies, the video maker and the self-check, each green, waiting or red, plus storage and queue.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/dash-votes.jpg" alt="Viewer votes"><br><b>Viewer votes</b><br><sub>What viewers picked at the end of each Part 1, counted from the comments.</sub></td>
    <td><img src="docs/img/dash-cmdk.jpg" alt="Command menu"><br><b>⌘K</b><br><sub>Jump to any page, pause or resume posting, post anything due, refresh stats.</sub></td>
  </tr>
</table>

<details>
<summary><b>Everything else in the dashboard</b></summary>
<br>

| Page | What it's for |
|---|---|
| Overview | Totals, views over time, autopilot status, the next post with its countdown |
| Watch / Upcoming / Posted | Play any video, hold or reorder the queue, post one now |
| Calendar | Every slot for the coming days |
| Comments | Every comment, the replies sent, and anything sensitive waiting for you |
| Insights | Best stories, best posting times, top videos |
| Website posting | Connect Instagram and YouTube once; the site does the rest |
| Settings | Posting times, platforms, pause |

<p align="center"><img src="docs/img/dash-mobile.jpg" width="260" alt="Phone view"><br><sub>Works on your phone too.</sub></p>
</details>

<br>

## 🍎 Mac app

<img src="docs/img/app-icon-160.png" align="right" width="110" alt="HUSHFLOOR app icon">

The dashboard as a real Mac app: its own window and Dock icon, dark title bar, remembers its size, keeps you signed in,
**⌘1–⌘6** to jump between pages, and outside links open in your browser. Open source (MIT), in [`desktop/`](desktop).

<p><a href="https://github.com/ecomzioles/stickman-vids/releases/latest/download/HUSHFLOOR.dmg"><img src="https://img.shields.io/badge/Download-HUSHFLOOR.dmg-E9A23B?style=for-the-badge&logo=apple&logoColor=white" alt="Download HUSHFLOOR.dmg"></a></p>

1. Click **Download** above: the `.dmg` downloads straight away (Apple silicon and Intel).
2. Open it and drag **HUSHFLOOR** into **Applications**.
3. First launch only: right-click the app → **Open** → **Open**. It isn't signed with a paid Apple certificate, so macOS asks once.

<sub>New version? Actions → <b>Mac app</b> → Run workflow with a higher number; the Download button always points at the newest one.</sub>

<br>

## 🎞️ Animated auto vids (new format, off until approved)

A second format is wired in but **switched off**: 30–45 second Pixar-style 3D shorts with character dialogue, one-word
captions and fast cuts (style study: [`reference/animated-auto/`](reference/animated-auto)). Gemini writes each episode,
Gemini images + Veo 3 make the shots ([`automation/autovid/`](automation/autovid)) and Remotion assembles them
([`studio/scripts/autovid-render.ts`](studio/scripts/autovid-render.ts)). Each one is a standalone video in its own posting slot
(no two-parters), id `av-001`, `av-002`, ….

- **The switch:** dashboard → Daily videos → **Content**: *Stickman* (default) or *Animated auto vids*. It is stored as
  `settings/main.factory.contentMode`. While it says Stickman nothing about the stickman channel changes.
- **Cost:** unlike the stickman videos this is not free. Veo is about **$15–30 per video (estimate)**, paid on the Gemini key's
  Google account. Each nightly run is capped at `factory.autovidMaxUsd` (default **$25**), so by default a run makes one video.
- **Test first:** *Make a test autovid* on the same card (or Actions → Daily videos → Run workflow with `autovid_test` = `yes`)
  makes one video, puts it on the Watch page marked **For review** and attaches it to the run as the `autovid-test` artifact.
  It is never scheduled or posted.
- **Cutover:** (a) make test autovids, (b) the owner approves one, (c) set Content to Animated auto vids, which stops new
  stickman videos from the next run, (d) cancel the stickman videos still queued. The exact steps are in
  [`automation/RUNBOOK.md`](automation/RUNBOOK.md#animated-auto-vids).

<br>

## 💸 What it costs

| Part | Tool | Price |
|---|---|---|
| Story writing, comment replies | Google Gemini (free API key) | **Free** |
| Narrator | Kokoro, open source, runs on the render server | **Free** |
| Rendering | Remotion + ffmpeg on GitHub Actions (~2,900 of GitHub Pro's 3,000 minutes) | **Included** |
| Website, posting, timers | Vercel Hobby · Composio · Supabase cron | **Free** |
| Database, video storage | Supabase free plan (~6 MB per video, deleted once posted) | **Free** |

No paid text-to-speech anywhere. (The very first test episodes tried a paid voice; everything since is Kokoro.)
The one paid exception is the Animated auto vids format above (Veo, an estimated $15–30 per video). It stays off until the owner switches it on.

<br>

## 🔧 Under the hood

| Folder | What's inside |
|---|---|
| [`studio/`](studio) | The video studio: Remotion scenes, stickman rig, captions, sound design, story checker and quality checks |
| [`automation/factory/`](automation/factory) | The nightly video maker: Gemini → checker → Kokoro → render → upload → schedule |
| [`automation/voice/`](automation/voice) | Free Kokoro narration |
| [`automation/supabase/`](automation/supabase) | The locked upload gateway (edge function) and database setup |
| [`web/`](web) | The dashboard, the posting engine and the reply engine (Next.js on Vercel, London region) |
| [`desktop/`](desktop) | The Mac app (Electron) |
| [`.github/workflows/`](.github/workflows) | `factory.yml` (nightly videos) and `desktop.yml` (build the .dmg) |
| [`automation/RUNBOOK.md`](automation/RUNBOOK.md) | Every detail, for whoever maintains it |

**Built with:** Remotion · React · TypeScript · ffmpeg · Kokoro-82M (ONNX) · Google Gemini · Next.js · Supabase (Postgres, pg_cron, Storage, Edge Functions) · Vercel · Composio · GitHub Actions · Electron

<details>
<summary><b>Safety and privacy</b></summary>
<br>

- No passwords or keys in the code. Secrets live in the database's private vault and in Vercel. The nightly run signs in with GitHub's own short-lived identity token, so there is nothing to leak.
- Video storage is locked: only the gateway can upload or delete, while videos stay playable for viewers.
- Dashboard sign-in is rate-limited, and the site is hidden from search engines.
- Comment replies skip spam and abuse, and never answer anything sensitive; those wait for a human.
</details>

## Running the factory on a box

The GitHub Actions schedule is off. A Linux box (8 cores, ffmpeg, Chrome, Node 24, Python 3.13) makes the videos. The dashboard toggle **Continuous production** is the only switch. While it is on, `hushfloor-factory.service` keeps a buffer of slots filled, backs off on quota errors, and restarts on crash and on boot. Turn it off in the dashboard and the loop stops after the episode it is on.

```bash
bash automation/factory/setup-box.sh
# fill /etc/hushfloor/factory.env: FACTORY_KEY, GEMINI_API_KEY, SUPABASE_URL
sudo systemctl restart hushfloor-factory
```

| Env | What |
|---|---|
| `FACTORY_KEY` | `x-factory-key` for the Supabase factory function (sign, put, log) |
| `GEMINI_API_KEY` | Used when the function does not hand the key to a box caller |
| `SUPABASE_URL` | `https://jlsiabmtwkjehvitfzjt.supabase.co` |
| `FACTORY_LIBRARY` | Masters kept locally. Default `/workspace/hushfloor/library` |
| `FACTORY_REMASTER` | Remastered files. Default `/workspace/hushfloor/remastered` |
| `KOKORO_DIR` | Kokoro weights. Default `/workspace/hushfloor/tts` |
| `KOKORO_VOICE` | `am_michael`, speed `KOKORO_SPEED=0.92` (~160 wpm) |

One batch: `npm run factory -- --count 2`. Remaster a library copy: `npm run remaster -- --episode hf-123` or `--all`. The navy end card in the last 6–8 seconds is cut before the story is transcribed. The TikTok queue file is `/workspace/hushfloor/tiktok-queue.json`.

Finished masters stay on the box and are uploaded to Supabase only within three days of the slot. GitHub is not used for artifacts, LFS or caches. `workflow_dispatch` on Daily videos remains only as a manual fallback.

### Connect TikTok (once)

1. Dashboard → **Posting** (or Settings → **Connect TikTok**).
2. If the Composio key is missing: platform.composio.dev → your project → Settings → API Keys → create an `ak_` key → paste it → **Save key**.
3. On the TikTok card press **Connect TikTok**.
4. On the Composio page press **Continue**, sign in to TikTok, press **Authorize**, and allow every permission.
5. Back on the dashboard, press **Use this account**.
6. Turn **website posting** on if it is off.

After that the 5-minute timer posts each due video with Composio's TikTok toolkit (`TIKTOK_UPLOAD_VIDEO`). Until an account is chosen, `GET /api/tiktok` with header `x-autopost-key` still returns the next file URL and caption, and `POST /api/tiktok` marks it posted. Captions use the hook, a follow line, and rotating tags. They do not use #reels, #explore or #shorts.

<details>
<summary><b>Make videos by hand</b></summary>
<br>

**Actions → Daily videos → Run workflow** and enter how many (an even number; every story has two parts).
Or render one episode locally: `cd studio && npm install && npm run build -- episodes/hf-092.json`.
</details>

<br>
<p align="center"><sub>Lights off. Sound on. 🌙</sub></p>
