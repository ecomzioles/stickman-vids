<p align="center"><img src="docs/img/banner.svg" alt="HUSHFLOOR — stories after midnight" width="100%"></p>

<p align="center">
  <b>A horror channel that runs itself.</b><br>
  Stickman horror stories, written, voiced, animated and posted every day with no one at the controls.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/cost-%C2%A30%20a%20month-7CF3FF?style=for-the-badge" alt="Cost £0 a month">
  <img src="https://img.shields.io/badge/voice-Kokoro%20(free%2C%20open%20source)-A78BFA?style=for-the-badge" alt="Voice: Kokoro">
  <img src="https://img.shields.io/badge/stories-Google%20Gemini%20(free)-FF5C9A?style=for-the-badge" alt="Stories: Gemini">
  <img src="https://img.shields.io/badge/posts-Instagram%20%2B%20YouTube-46A879?style=for-the-badge" alt="Instagram and YouTube">
</p>

---

## 🎬 What it makes

Every video is a short horror film in two parts. Part 1 ends on a choice ("open the door or hide?"), viewers vote in the comments,
and Part 2 pays it off. Calm narrator, karaoke captions, sound design, a clock in the corner, and something in the dark.

<p align="center">
  <img src="docs/img/hf-082.jpg" width="15%" alt="The Babysitter">
  <img src="docs/img/hf-086.jpg" width="15%" alt="The Bell">
  <img src="docs/img/hf-088.jpg" width="15%" alt="The Back Seat">
  <img src="docs/img/hf-090.jpg" width="15%" alt="The Basement">
  <img src="docs/img/hf-092.jpg" width="15%" alt="Grandma's House">
  <img src="docs/img/hf-096.jpg" width="15%" alt="The Campsite">
</p>

**One episode, frame by frame** (*Night Ward*: "Bed four has been empty for eleven years."):

<p align="center"><img src="docs/img/strip-hf-084.jpg" width="100%" alt="Frames from Night Ward"></p>
<p align="center"><img src="docs/img/strip-hf-098.jpg" width="100%" alt="Frames from The Dare"></p>

---

## ⚙️ How it runs (nobody touches anything)

```mermaid
flowchart LR
  A["🌙 2 AM · GitHub Actions"] --> B["✍️ Gemini writes a two-part story"]
  B --> C["✅ Story checker<br/>(hook, clock, pacing, rules)"]
  C -->|fails| B
  C --> D["🎙️ Kokoro voice<br/>(free, runs on the server)"]
  D --> E["🎞️ Remotion render<br/>+ sound design"]
  E --> F["🔍 30+ quality checks"]
  F --> G["🔐 Locked upload gateway"]
  G --> H["📅 Schedule"]
  H --> I["🌐 Website posts at the slot<br/>Instagram + YouTube"]
  I --> J["💬 Replies to comments<br/>+ counts votes"]
```

| When | What happens | Runs on |
|---|---|---|
| Every night, ~2 AM UK | Writes 4 new videos (2 stories), voices, renders, checks and schedules them | GitHub Actions |
| Every 5 minutes | Posts anything due on Instagram and YouTube, with the first comment | The website + a database timer |
| Every 10 minutes | Answers new comments in the channel voice, counts poll votes | The website (Gemini) |
| Every hour | Refreshes views, likes and comments · runs a self-check | The website + the database |

Each night the writer gets a new **setting** (~70), **story shape** (16: time loops, 999 calls, doppelgangers, cursed objects…)
and **hook style** (8), and is told not to repeat anything from its last 12 stories. You can steer it, or ban themes, from the dashboard.

---

## 💸 What it costs: nothing

| Part | Tool | Price |
|---|---|---|
| Narrator voice | [Kokoro-82M](https://github.com/thewh1teagle/kokoro-onnx), an open-source voice that runs on the render server | **Free** |
| Story writing + comment replies | Google Gemini (free API key) | **Free** |
| Rendering | Remotion + ffmpeg on GitHub Actions (about 2,900 of the 3,000 minutes in GitHub Pro) | **Included** |
| Website + posting | Vercel (Hobby) + Composio | **Free** |
| Database + video storage | Supabase (free plan, about 6 MB per video, deleted once posted) | **Free** |

> No paid text-to-speech anywhere. (Very early test episodes used a paid voice; everything since uses Kokoro.)

---

## 🖥️ The dashboard

A private control room with live stats, the posting queue, comments, viewer votes and system health.

<p align="center"><img src="docs/img/dash-ov.jpg" width="100%" alt="Dashboard overview"></p>

<table>
  <tr>
    <td width="50%"><img src="docs/img/dash-fac.jpg" alt="Daily videos page"><br><sub><b>Daily videos</b>: robot writer, story direction, story lab, the next 4 days of slots</sub></td>
    <td width="50%"><img src="docs/img/dash-sys.jpg" alt="System page"><br><sub><b>System</b>: the four engines, storage and queue at a glance</sub></td>
  </tr>
  <tr>
    <td><img src="docs/img/dash-cmdk.jpg" alt="Command menu"><br><sub><b>⌘K command menu</b>: jump anywhere, pause, post now, refresh stats</sub></td>
    <td align="center"><img src="docs/img/dash-mobile.jpg" width="45%" alt="Phone view"><br><sub>Works on your phone</sub></td>
  </tr>
</table>

<sub>Screenshots show demo data.</sub>

---

## 🗂️ What's in here

| Folder | What it is |
|---|---|
| [`studio/`](studio) | The video studio: Remotion scenes, the stickman rig, captions, sound design, quality checks. `npm run build -- episodes/<id>.json` makes a video. |
| [`automation/factory/`](automation/factory) | The nightly video maker (`run.py`): Gemini story → checker → Kokoro → render → upload → schedule. |
| [`automation/voice/`](automation/voice) | Free Kokoro narration. |
| [`automation/supabase/`](automation/supabase) | The locked upload gateway (edge function) and database setup. |
| [`web/`](web) | The dashboard and the posting / reply engine (Next.js on Vercel). |
| [`.github/workflows/factory.yml`](.github/workflows/factory.yml) | The nightly schedule. Run it by hand from **Actions → Daily videos → Run workflow**. |
| [`automation/RUNBOOK.md`](automation/RUNBOOK.md) | Everything in detail, for whoever maintains it. |

## 🔐 Safety

- No keys in the code. Secrets live in the database's private vault and in Vercel, and GitHub signs in with its own short-lived identity token.
- Storage is locked: only the gateway can upload or delete, while videos stay publicly playable.
- The dashboard sign-in is rate-limited, and comment replies never answer spam or anything sensitive (those go to you).

<p align="center"><sub>🌙 Lights off. Sound on.</sub></p>
