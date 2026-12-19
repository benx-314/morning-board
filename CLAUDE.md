# Morning Board

A one-page morning brief / day debrief dashboard made of widgets. Visitors add, remove,
reorder (drag), resize and configure widgets; layout and settings are saved in the
browser (localStorage). Signing in (Board settings) logs the daily checklist to
Supabase.

## Stack
- **Front end:** plain HTML + CSS + vanilla JS (ES modules), no build step. Lives in
  `public/`. Dark theme by default; must work on phones with no horizontal scroll.
  - No header: the page is only the widget grid. **Press and hold anywhere** (not on a
    control) for ~0.9 s: a light ring fills clockwise from 12 o'clock, then edit mode
    opens. Edit mode shows snap cells, per-card settings (sliders icon) and remove, and
    a bottom bar with "+ Add widget", "Settings" (board settings) and "Done" (Esc or
    another hold also exits).
  - Layout: 4-column grid; each widget stores a cell `x, y` and a size `w × h` in cells
    (1–4 each). Size is chosen in the widget's settings: a 4×4 pad, always shown in its
    own box at the top, with the current shape filled in. The top-left cell is fixed;
    the pointer moves the bottom-right corner (outline preview) and a click / tap sets
    it. Widgets start from a preset (`defaultSize`: small 1×1, medium 2×1, large 2×2);
    old saves with a named `size` are converted. Widgets can be placed anywhere: gaps
    and empty rows are kept (edit-mode cells fill the screen plus two spare rows).
    Dropping onto occupied cells moves the others to the nearest free cell.
    **Every widget must work at every size (1×1 to 4×4) and on phones.** Card bodies
    are CSS containers (`container-type: size` from 601 px up, `inline-size` on
    phones), so widgets scale text with `cqi` / `cqb` units, use `@container` queries
    and `.card[data-w][data-h]` selectors. app.js sets `data-overflow` on card bodies
    and `[data-fit]` previews whose content doesn't fit; CSS fades their bottom edge
    instead of cutting text mid-line. Under 961 px wide, widgets flow in reading order (max 2 columns on
    tablets, 1 on phones) and dragging reorders them. Arrow keys move a focused card.
  - Board settings live in `localStorage["morningboard:prefs"]` (`{ glass: "frosted" |
    "liquid" }`). theme.js applies `data-glass` on `<html>` before first paint. Liquid
    glass = clear tint, strong blur/saturation, a bright masked gradient rim and inner
    glow on cards and the edit bar; the drawing popup's paper gets a glass frame.
  - Theme: `public/js/theme.js` sets `data-theme` on `<html>`: light/white between
    sunrise and sunset, dark/black otherwise. Uses saved coordinates in
    `localStorage["morningboard:coords"]` if a widget stored them, else estimates from
    the time zone. `?theme=light|dark` forces one for testing.
  - Background: `public/js/background.js` draws blue/orange dust on two canvases
    (grains + a low-res glow) following a curl-noise flow; pointer movement stirs it.
    One CSS `filter: blur()` on `.bg-blur` covers the whole background (haze + both
    canvases), so no individual specks are visible. Respects
    `prefers-reduced-motion`. Widget cards are frosted glass (`backdrop-filter`).
- **Supabase** (project `morning-board`, ref `wnarkvuimznkopzhjwle`): email + password
  accounts and the `checklist_log` table (`user_id, day, task, done`), with row-level
  security so each person only sees their own rows; `anon` has no access. The browser
  talks to it directly through `public/js/cloud.js` using the project URL and the
  *publishable* key (safe to be public; RLS protects the data). Never put the secret /
  service-role key in `public/`. Schema changes go in `supabase/migrations/`.
  Session is kept in `localStorage["morningboard:session"]`.
- **Back end:** Vercel serverless functions in `api/` (Node). Every call to an outside
  API (weather, news, Claude, calendar) goes through these. API keys are read from
  environment variables and must **never** reach the browser.
- **Caching:** API responses set `Cache-Control: s-maxage=…, stale-while-revalidate=…`
  so Vercel's CDN absorbs repeat requests. The browser also caches the last result per
  widget so the page paints instantly.
- **Local dev:** `python3 -m http.server 4173 -d public` (also in `.claude/launch.json`
  as "static") serves the front end; `/api` calls 404 there and server-backed widgets
  say so. Node isn't installed yet; once it is, a `node dev-server.js` should serve
  `public/` and run `api/*.js` like Vercel (Node 20+). `package.json` sets
  `"type": "module"` so the functions are ES modules.
- **RSS:** `public/js/rss.js` is a DOM-free RSS/Atom parser shared by the browser and
  `api/` (only http(s) links are kept).

## Widgets
Client-only: greeting + clock, to-do, note / quote, countdown, daily checklist
(items in settings; card is a green ring filling clockwise with "done/total" in the
middle; clicking opens an always-liquid-glass popup table, dates × tasks, with a
checkbox per cell; history kept locally in `state.log` and synced to Supabase when
signed in, failed saves queued in `state.pending`),
journal and drawing (one entry / picture per day; clicking the card opens a centred
popup over the blurred board; drawings are saved as WebP, last 30 days kept),
dream journal (popup like the journal, with a title, text and tags: lucid / vivid /
recurring / nightmare; the card shows last night's dream and a streak of mornings),
goals (one deadline per widget, `state.deadline` / `state.start`, shared by all its
goals in `state.goals`; add another Goals widget for another date; one bar shows how
much of the time from setting the deadline to the deadline has passed, green → orange
in the last quarter → red when overdue; 1×1 shows the countdown large with "N of M
done", bigger cards also list the goals; clicking opens a popup to set the deadline
and add, edit, complete or delete goals; old saves with per-goal dates are converted
on read),
running science (one hand-checked running science fact per day with its source, from
a list in `runfact.js`; "Another" shows the next one).
Server-backed: running news (`api/running-news.js` merges RSS from LetsRun, Canadian
Running, iRunFar and optionally Runner's World; no key; sources picked in settings;
CDN-cached 15 min, last result kept in widget state), weather (Open-Meteo), news (RSS feeds, optional Guardian API),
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
