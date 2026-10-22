# Night Studio

An automated stickman horror series. Every day at peak times, a scheduled Claude run writes a complete,
original episode with a hook, voices it with one locked human-sounding narrator, renders a 1080x1920 video
with karaoke captions, rule cards, phone UI and sound design, checks it against 30+ quality gates, and posts it
to Instagram Reels, YouTube Shorts and (once connected) TikTok. Numbers, the schedule and the story live in the
**Night Ledger** dashboard: https://claude.ai/artifact/AhT6ajceaJALzxt8ApiR38

| Folder | What it is |
|---|---|
| `studio/` | The video studio (Remotion + ffmpeg). `npm run build -- episodes/<file>.json` makes a video. See `studio/README.md`. |
| `automation/` | `RUNBOOK.md`: what the scheduled run does, step by step. `config.json`: accounts and posting times. |
| `dashboard/` | `ledger.html`: the dashboard page (published as a private claude.ai artifact). |

## How it runs (nothing for you to do)
- **13:15 and 21:15 UK** (UK lunch and evening peaks; your brainrot posts keep 12:00, 17:00, 20:00): a run starts 17 minutes
  earlier, makes one episode and posts it. Instagram posts at the slot.
- **YouTube**: Composio's shared YouTube app runs out of daily uploads most afternoons. When that happens the run stores the
  video and a second run at **08:02 UK** (right after YouTube's quota resets) uploads it and schedules it for 13:15.
  Connecting your own Google Cloud app in Composio removes the wait (see below).
- **Post now / Pause / posting times**: buttons in the dashboard. Post now accepts a note ("make it part 2", "new story about a lift").
- **Stories**: every video is a complete story with a hook in the first three seconds. If a story needs more room, the next video is
  its part 2 (its own hook and payoff, opening with the audience's poll choice). Set the poll winner or add story ideas in the dashboard.

## Cost
Rendering, scheduling, the dashboard and posting are free. The narrator is ElevenLabs through Composio at about $0.04-0.10 per episode
(the only paid step). To make it free: connect your own ElevenLabs account in Composio (the free plan has 10,000 characters a month,
about 12 episodes) or switch `studio/voice.lock.json` to `"mode": "recorded"` and record the narration yourself.

## Connect TikTok
1. Open https://dashboard.composio.dev → **Connected accounts** (or *Apps*) → search **TikTok** → **Connect** and sign in with your TikTok account.
   Or press **Connect** next to TikTok on the dashboard's *Platforms* page; it opens the same Composio sign-in link.
2. Approve the permissions (video upload and publish).
3. That's it: the next run sees an ACTIVE TikTok connection and posts there too. Note: until TikTok audits the posting app, TikTok may only
   allow "Only me" visibility for API posts; the run uses the most public option TikTok offers.

## Make YouTube post instantly (optional, free)
In Google Cloud Console create a project, enable *YouTube Data API v3*, create an OAuth client (Web), then in Composio → YouTube →
*Auth config* → use your own client ID/secret and reconnect the channel. Your project then has its own upload quota.
