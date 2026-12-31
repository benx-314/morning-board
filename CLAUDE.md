# Morning Board

A one-page morning brief / day debrief dashboard made of widgets. Visitors add, remove,
reorder (drag), resize and configure widgets; layout and settings are saved in the
browser (localStorage). Signing in (Board settings) syncs the whole board to Supabase.

## Stack
- **Front end:** plain HTML + CSS + vanilla JS (ES modules), no build step. Lives in
  `public/`. Dark theme by default; must work on phones with no horizontal scroll.
  - No header: the page is only the widget grid. **Press and hold anywhere** (not on a
    control) for ~0.9 s: a light ring fills clockwise from 12 o'clock, then edit mode
    opens. In edit mode a click on a widget (or Enter) opens its settings and a drag
    moves it; it also shows per-card settings (sliders icon) and remove buttons, and
    a bottom bar with "+ Add widget", "Settings" (board settings) and "Done" (Esc or
    another hold also exits).
  - Layout: 4-column grid; each widget stores a cell `x, y` and a size `w × h` in cells
    (1–4 each). Size is chosen in the widget's settings: a 4×4 pad, always shown in its
    own box at the top, with the current shape filled in. The top-left cell is fixed;
    the pointer moves the bottom-right corner (outline preview) and a click / tap sets
    it. Widgets start from a preset (`defaultSize`: small 1×1, medium 2×1, large 2×2);
    old saves with a named `size` are converted. Widgets can be placed anywhere: gaps
    and empty rows are kept (cells fill the screen plus two spare rows, and only show while a widget is being moved; no
    outlines around widgets in edit mode).
    Dropping onto occupied cells moves the others to the nearest free cell.
    **Every widget must work at every size (1×1 to 4×4) and on phones.** Card bodies
    are CSS containers (`container-type: size` from 601 px up, `inline-size` on
    phones), so widgets scale text with `cqi` / `cqb` units, use `@container` queries
    and `.card[data-w][data-h]` selectors. app.js sets `data-overflow` on card bodies
    and `[data-fit]` previews whose content doesn't fit; CSS fades their bottom edge
    instead of cutting text mid-line. Under 961 px wide, widgets flow in reading order (max 2 columns on
    tablets, 1 on phones) and dragging reorders them. Arrow keys move a focused card.
  - **Look** (`public/js/look.js`, blocking script before theme.js, `window.MorningLook`):
    15 themes in `THEMES` (each needs `dark` and `light` colour lists; anything else falls
    back to `BASE`), fonts in `FONTS`, and every appearance choice. Saved in
    `localStorage["morningboard:prefs"]` as `{ theme, glass, custom: { <theme>: { …,
    colors: { dark, light } } } }`: only what the visitor changed, kept per theme. It
    writes CSS variables on `<html>` plus `data-look`, `data-glass` (`frosted | liquid |
    solid`), `data-titles`, `data-motion`, and fires `lookchange`. Fonts other than System
    load from Google Fonts, only when a theme or widget uses them (or the theme gallery is
    opened). "Save theme" stores the current look in `prefs.saved` (`my_…` ids, same shape as a
    theme plus `base`, the preset it came from; `data-look` is the base). Margins are
    `marginX` / `marginY`; the side margin gives way on narrow screens (`.grid` padding).
    Day / night: `data-page` is the time of day, `data-theme` the colour list in use.
    Untouched presets use their light list by day; a saved theme, or a preset with changed
    colours, has a `tone` and keeps that list day and night: only the page colour (`--page`)
    follows the day. When the two differ (`data-crossed`) widgets get solid enough to read,
    and widgets without a background use `--page-text`. `--bg` is the list's own page colour.
    New CSS must use the variables (`--accent`, `--font-title`, `--pad-x`,
    `--row`, `--scale`…), not fixed colours or sizes.
  - **Text styles:** `text: { <role>: {…} }` in the look, roles in `look.ROLES` (titles, headings,
    numbers, message, body, small, highlight; each a list of selectors). `textRule` turns one into
    CSS (one generated `<style>`), so widgets need no code; add new text classes to a role. Same
    settings and quick styles as text.js (`STYLE`, `QUICK`, `GROUPS`). `photos` tints news photos
    (`data-photos`). Inner spacing is `padX` / `padY` (`--pad-x`, `--pad-y`; old `pad` is converted).
  - `public/js/customize.js` builds Board settings: a drawer on the right (full popup on
    phones): "Preset themes" (always open at first), "Customized themes" (saved ones), then all
    controls, applied live; the footer's "Save theme" opens the naming popup. Say "widgets",
    not "cards", in anything visitors read.
  - `public/js/scene.js` draws the theme's background scene (stars, leaves, snow, contours…)
    on `#scene`, about 30 fps, still with reduced motion or "Moving background" off.
  - Each widget has its own look in `widget.look` (`title` show/hide, `name`, `font`,
    `size`, `align`, `accent`, `tint`, `bare`), set in its settings and applied by
    `applyLook` in app.js. With the title hidden the body fills the card and centres.
  - Liquid glass covers everything: cards, popups, bars and toasts blur what's behind them;
    controls get the same sheen and edge without blur (the `:where()` list in styles.css:
    add new controls there). Popups never scroll themselves (`overflow: clip`), only their
    `.dialog-scroll` does, so the glass rim stays on the frame.
  - Theme: `public/js/theme.js` sets `data-page` on `<html>`: the look's own
    light / dark choice, or (auto) light between sunrise and sunset, dark otherwise. Uses saved coordinates in
    `localStorage["morningboard:coords"]` if a widget stored them, else estimates from
    the time zone. `?theme=light|dark` forces one for testing.
  - Background: `public/js/background.js` draws dust in the theme's two glow colours on two canvases
    (grains + a low-res glow) following a curl-noise flow; pointer movement stirs it.
    One CSS `filter: blur()` on `.bg-blur` covers the whole background (haze + both
    canvases), so no individual specks are visible. Respects
    `prefers-reduced-motion`. Widget cards are frosted glass (`backdrop-filter`).
- **Supabase** (project `morning-board`, ref `wnarkvuimznkopzhjwle`): email + password
  accounts, `board_data` (`user_id, key, value, updated_at`: the synced board) and the
  `checklist_log` table (`user_id, day, task, done`), with row-level
  security so each person only sees their own rows; `anon` has no access. The browser
  talks to it directly through `public/js/cloud.js` using the project URL and the
  *publishable* key (safe to be public; RLS protects the data). Never put the secret /
  service-role key in `public/`. Schema changes go in `supabase/migrations/`.
  Session is kept in `localStorage["morningboard:session"]`. Sign-in takes an email or, for
  Gmail, just the part before the @ (a password is always needed: the site is public).
- **Sync** (`public/js/sync.js`, wired up in app.js): one row per item (`w:<id>` per widget,
  `prefs`, `coords`; null = deleted). `board.sync.base` remembers what was last agreed, so
  each item is taken, sent or merged. Incoming changes wait while the visitor is editing or
  typing. State that is only downloaded data must be listed in the widget's `cache` so it
  isn't synced.
- **Back end:** Vercel serverless functions in `api/` (Node). Every call to an outside
  API (weather, news, Claude, calendar) goes through these. API keys are read from
  environment variables and must **never** reach the browser.
- **Caching:** API responses set `Cache-Control: s-maxage=…, stale-while-revalidate=…`
  so Vercel's CDN absorbs repeat requests. The browser also caches the last result per
  widget so the page paints instantly.
- **Local dev:** `python3 dev/serve.py` (in `.claude/launch.json` as "dev", port 4174).
  Node isn't installed, so `dev/shim.js` runs the real `api/*.js` handlers in the page and
  `dev/serve.py` proxies their outside requests. localStorage `dev:headers` fakes Vercel's
  location headers. "static" (port 4173) serves only `public/`, so `/api` 404s there.
  `package.json` sets `"type": "module"` so the functions are ES modules.
- **Shared server code** is in `lib/` (`http.js` fetch + cache headers, `feeds.js` RSS
  merging, `factbank.js` generated facts). Outside requests must go through `lib/http.js`:
  the shim spots them by its User-Agent header.
- **Location:** `public/js/place.js`. The board's home location is
  `localStorage["morningboard:coords"]` (`{ lat, lon, name, region, country, approx }`),
  set by the first weather widget, used by theme.js and local news; a `homechange` event
  fires when it changes. First guess comes from Vercel's IP headers (`api/place.js`).
- **RSS:** `public/js/rss.js` is a DOM-free RSS/Atom parser shared by the browser and
  `api/` (only http(s) links are kept).

## Widgets
Client-only: greeting + clock, to-do, daily message (type `note`: a
message a day, your own, or a sticky note; note.js fits the text to the card), countdown, daily checklist
(items in settings; card is a green ring filling clockwise with just "done/total" in the
middle; clicking opens a liquid-glass popup table (except with solid glass), dates × tasks, with a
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
"Personal message" (type `text`, `text.js`: decorative words that size themselves to the widget; fill, outline, shadow,
glow, color split, screen lines and movement are layers that combine; "quick styles" are
presets of those settings; starts with no title and no background via `defaultLook`),
running science (one hand-checked running science fact per day with its source, from
a list in `runfact.js`; "Another" shows the next one).
Done goals show a solid green disc with the tick cut out (CSS mask `--tick-disc`).
Server-backed, no keys needed (news lists share `public/js/newsfeed.js`): running news
(`api/running-news.js`: LetsRun, Canadian Running, iRunFar, optionally Runner's World);
weather (`api/weather.js`: Open-Meteo forecast + air quality, US National Weather Service
alerts; metric from the API, converted in the widget; each widget can have its own place;
clicking opens the full forecast and place search); news (`api/news.js`: public RSS feeds by
topic; local news and followed keywords use Google News RSS search, which Google allows for
personal, non-commercial use only); fact of the day (`api/fact.js`: "Did you know" lines
from Wikipedia in `lib/factbank.js`, picked by day + an optional loose category typed on the
card or in settings; unusual subjects fall back to a live Wikipedia search. Refresh the bank
about yearly with `python3 dev/build_facts.py`; text is CC BY-SA, so keep the article link).
News: adding it first asks for topics (the widget's `setup`, shown by `openSetup` in app.js), with
a list of sports when Sports is on; `editor` shows the same tiles in settings. Topic and sport ids
must match `TOPICS` / `SPORTS` in `api/news.js`. Photos come from the feeds, or the article's
og:image (`lib/photos.js`, which also asks for small versions); the browser loads them from the news
sites. "As many as fit" (default) never shows a cut-off headline.
Not built yet: AI headlines (Claude + web search), agenda (private ICS URL), morning brief /
day debrief (Claude, from a summary of the other widgets).

The "Add a widget" dialog is a grid of icon + title + description; a new widget type needs
an icon in `WIDGET_ICONS` in app.js.

Widget modules live in `public/js/widgets/`; each exports
`{ type, title, description, defaultSize, defaults, fields, initialState, render, panel? }`
(see the comment in index.js) and is
registered in `public/js/widgets/index.js`.

## APIs and environment variables (set in Vercel → Project → Settings → Environment Variables)
| Variable | Needed for | Required |
|---|---|---|
| `ANTHROPIC_API_KEY` | AI headlines, brief / debrief | yes (paid) |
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
