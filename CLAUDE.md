# Morning Board

A one-page morning brief / day debrief dashboard made of widgets. Visitors add, remove,
reorder (drag), resize (small / medium / large) and configure widgets; layout and
settings are saved in the browser (localStorage). Supabase may be added later for
accounts / cross-device sync.

## Stack
- **Front end:** plain HTML + CSS + vanilla JS (ES modules), no build step. Lives in
  `public/`. Dark theme by default; must work on phones with no horizontal scroll.
  - Drag-to-reorder: SortableJS from a pinned CDN version.
  - Theme: `public/js/theme.js` sets `data-theme` on `<html>` from the time of day
    (light/white 07:00–18:59, dark/black otherwise). `?theme=light|dark` forces one
    for testing. Colours are CSS tokens in `:root` / `:root[data-theme="light"]`.
  - Background: `public/js/background.js` draws blue/orange dust on two canvases
    (grains + a blurred low-res glow) following a curl-noise flow; pointer movement
    stirs it. CSS haze blobs drift behind it. Respects `prefers-reduced-motion`.
    Widget cards are frosted glass (`backdrop-filter`).
- **Back end:** Vercel serverless functions in `api/` (Node). Every call to an outside
  API (weather, news, Claude, calendar) goes through these. API keys are read from
  environment variables and must **never** reach the browser.
- **Caching:** API responses set `Cache-Control: s-maxage=…, stale-while-revalidate=…`
  so Vercel's CDN absorbs repeat requests. The browser also caches the last result per
  widget so the page paints instantly.
- **Local dev:** until the `/api` functions exist, `python3 -m http.server 4173 -d public`
  (also in `.claude/launch.json` as "static"). Once they exist, `node dev-server.js`
  serves `public/` and runs `api/*.js` like Vercel (needs Node 20+).

## Widgets
Client-only: greeting + clock, to-do, note / quote, countdown.
Server-backed: weather (Open-Meteo), news (RSS feeds, optional Guardian API),
AI headlines (Claude + web search), agenda (private ICS URL), morning brief / day
debrief (Claude, from a summary of the other widgets).

Widget modules live in `public/js/widgets/`; each exports
`{ type, title, defaults, render(el, settings, ctx), settingsForm(settings) }` and is
registered in `public/js/widgets/index.js`.

## APIs and environment variables (set in Vercel → Project → Settings → Environment Variables)
| Variable | Needed for | Required |
|---|---|---|
| `ANTHROPIC_API_KEY` | AI headlines, brief / debrief | yes (paid) |
| `GUARDIAN_API_KEY` | news keyword search | optional |
| `BOARD_PASSPHRASE` | locks AI endpoints to people who know it | optional |
| `CALENDAR_ICS_URL` | agenda widget default calendar | optional |

Claude model: `claude-opus-5-5` (current default) with server-side refusal fallbacks.
Open-Meteo and RSS need no keys.

## Workflow (must follow)
- GitHub repo: `benx-314/morning-board` (public). Use the gh CLI at `~/.local/bin/gh`;
  the app's GitHub connector is unreliable.
- Vercel (Hobby) deploys from `main`: every push to main goes live.
- **Never push directly to main.** Each change goes on its own branch with a pull
  request against main.
- **Before opening a PR**, run the site locally and check it in a browser: page loads,
  widgets render, no console errors.
- **Merge a PR only when the owner says so.**
- Don't change the global git name / email (they match the GitHub account, which
  Vercel Hobby requires).
- Don't create accounts or API keys for the owner; tell them which to create and where.
- Ask before anything that costs money or publishes outside the repo.
- Keep updates in plain language.
