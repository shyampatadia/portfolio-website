# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository shape

Two independently deployed apps in one repo:

- **Frontend** (repo root) — Vite + React 18 (JSX, no TypeScript). The portfolio page is hand-written CSS + Motion + Lenis; the blog post page still uses Tailwind + shadcn/ui. Deploys to GitHub Pages via `.github/workflows/deploy-pages.yml` on push to `main`.
- **Backend** (`backend/`) — FastAPI + Supabase, deployed separately to Vercel (`backend/vercel.json`). The frontend never imports backend code; they talk only over HTTP.

> **`README.md` is stale.** It describes an earlier Alpine.js + SQLAlchemy + `assets/css` architecture that no longer exists. Trust the code, not the README.

## Commands

### Frontend (run from repo root)

```bash
npm install
npm run dev        # Vite dev server, http://127.0.0.1:4173 (strictPort — fails if busy)
npm run build      # -> dist/  (three entry points, see below)
npm run preview    # serves dist/ on http://127.0.0.1:4174
```

There is no lint or test setup for the frontend.

### Backend (run from `backend/`)

```bash
# deps: uv.lock is authoritative; requirements.txt mirrors it for pip users
uv sync                                   # or: .venv\Scripts\activate && pip install -r requirements.txt
uvicorn app.main:app --reload             # http://localhost:8000, docs at /api/docs

pytest                                    # pytest.ini already sets -v --tb=short
pytest tests/test_blog.py
pytest tests/test_blog.py::TestBlogPostCreation
pytest tests/test_blog.py::TestBlogPostCreation::test_create_blog_post_author_id_not_none
pytest -x --cov=app --cov-report=html
```

The backend requires `backend/.env` (see `.env.example`); `app.core.config.Settings` fails at import if `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_KEY`, `SECRET_KEY`, `ADMIN_EMAIL`, or `ADMIN_PASSWORD` are missing. Tests do not need it — `tests/conftest.py` injects env vars and monkeypatches `supabase.create_client` **before** importing `app.main`. Any new test module must rely on that ordering (import app objects only after conftest has loaded) and mock Supabase rather than hitting a real database.

## Frontend architecture

### Four build entry points

`vite.config.js` declares a multi-page rollup input:

- `index.html` → `src/main.jsx` → `src/site/Site.jsx` — the portfolio SPA.
- `blog/post.html` → `src/blog-post.jsx` — a standalone page mounting its own React root, reached as `/blog/post.html?slug=<slug>`.
- `resume.html` → `src/resume.jsx` → `src/resume/Resume.jsx` — the resume on one sheet: experience, education and projects on the left (one entry open at a time), skills and certifications always in view on the right, and threads (`threads.js`) that tie each entry to the skill areas it used. All text is in `src/resume/facts.js` (academic, plain statements; keep sample sizes, intervals and limits beside results, no rankings; `uses` must be true). It has its own palette in `resume.css`: petrol and warm stone with copper as the only accent. Rejected: a different colour per role ("i dont want a rainbow"), long scrolling, and skills tucked away. A Fun / Classic switch (`?view=classic`, kept as `sp-resume-view`) shows `public/resume.pdf` as it is instead (`Paper.jsx`, PDF.js from the CDN, loaded only then).
- `admin/index.html` → `src/admin.jsx` → `src/admin/AdminApp.jsx` — the admin panel.

Markdown is parsed by `src/lib/markdown.js` (`parseMarkdown` returns block descriptors) and **rendered separately by each caller**: `src/blog-post.jsx` renders blog-page components, `src/admin/screens/PostEditor.jsx` renders the same blocks with admin styling. That shared parser is what keeps the editor preview honest, so extend the parser there rather than forking it. There is no markdown library.

### The portfolio page (`src/site/`)

- `Site.jsx` — every section plus the shell. Sections are tabs, not routes: a Radix `Tabs` root with one `PageTransition` per section inside `AnimatePresence`. The active section lives in `window.location.hash`; `sectionFromHash` keeps legacy hashes working (`#summary`→about, `#certifications`→credentials, `#research`→projects, `#blog`→writing, `#bookshelf`→reading). Projects also keeps the open item in `?project=<slug>`. Adding a section means adding it to `navGroups`, `navIcons` and the `content` map in `Site`.
- `interactions.jsx` — the shared Motion pieces and tokens (`EASE`, `DUR`): `SmoothScroll` (Lenis driven from Motion's frame loop), `PageTransition`, `FloatingNavigation`, `MorphDialog`, `SlidingNumber`, `Reveal`, `WordReveal`, `useScrollMap`.
- `living-words.jsx` + `aboutContent.hello` (About, one screen of large sentences where `[word]` acts out its meaning: *validate* is squashed, stretched and springs back (only that word; an effect running over all the text was rejected as distracting), a cursor lifts *computer-use agents*, *infinity* walks a figure of eight; pressing empty space drops marbles). They take turns by themselves; hover, tap or focus starts one. A new `[word]` needs a case in `act` plus entries in `ORDER` and `LASTS`. The last line names the last book read, with its cover (`src/site/assets/book-infinity.jpg`). `aboutContent.more` is the sentence that leads to the other sections. Layout: photo and links in a left column, words beside it, the book and `more` side by side below; `ContourField` (`landing-lines`) runs round the edges and `.lw-text::before` is a patch of paper that keeps its lines out of the words. On phones the lines are off and the photo column dissolves (`display: contents`). The text is plain and connected: not a list of projects, no slogans, and the wildfire assistantship is deliberately left out here (it lives on Experience). Rejected: career retellings, a large portrait, label/value fact tables, and a static bio that summarised projects.
- `paper-line.jsx` (Credentials: the certificates hang from a line on clips, sway with the pointer or a swipe, and can be pulled with a mouse; each has a generated rosette seal round the issuer's logo). It lists `credentialsContent.certifications`; a new one needs no code, though the desktop row is laid out for three. The sheets are drawn, not copies of the originals, so keep the link to the real one.
- `book-row.jsx` (Reading: the books stand in a row, covers forward, moved by drag, swipe, sideways scroll or arrows). **Everything comes from the admin; never write per-book content in code**, because books are added and edited there. Spine and glow colours come from the cover, a missing or broken cover gets a drawn one, and any number of books works (it loops from five up). Order: reading, read (latest `date_finished` first, then latest added), to-read; the latest finish date is labelled "The last one I read". The page reloads the list when its tab comes back into view. The last-book line on About is still typed in `content.js`. Rejected: a plain shelf, and hand-drawn pop-ups per book.
- `slice-mark.jsx`: `SliceMark`, the contour emblem in every page header (a flat cut of a layered 4D surface, a different one per page).
- `contour-field.jsx` (the live contour-line canvas behind the footer and the Experience map; a peak can be anchored to an element ref and blends the terrain into a hill centred on it), `journey-globe.jsx` (the Mumbai to Worcester globe on Education; its continents are precomputed contour loops in `world-land.js`, generated offline from Natural Earth 1:110m land, so treat that file as data), `skill-sand.jsx` (Skills: sand on a vibrating plate, one Chladni figure and one note per skill; sound off by default), `figures.jsx` (code-drawn project figures, used on the home page, as the no-WebGL2 fallback, and as the "numbers" chart where the data is real).
- `education-notebook.jsx` + `class-scenes.js` (Education: a notebook. On wide screens a book whose leaves turn in 3D, each leaf with a front and a back page that stay mounted; on phones `Pad`, a ring-bound pad with one class per page that turns under your finger). Book pages come from `pagesFor`, two to a spread, so keep the count even; each semester in `educationContent`'s `terms` takes one spread: its first class fills the left page, the next two share the right. A new class needs a `scene` name exported by `class-scenes.js`, or the page breaks; `built` lists project slugs. Class names come from the WPI transcript. Its CSS uses the `nb-` prefix because `.book` belongs to Reading.
- `experience-story.jsx` + `story-scenes.jsx` (Experience: the career as one sentence; on wide screens one clause is open at a time, on phones every job is laid out with swipe rows). A new job needs a `story` clause and `did` points in `experienceContent` **and** a `looks[start]` entry (drawing, scene, one icon per point), or the page breaks. The map behind it (`Ground`) sticks inside the page box, not `position: fixed`, because page transitions put a transform on the page. Text sits on a faded patch of paper so no contour line runs through words.
- `work-sand.jsx` + `work-scenes.js` (the Projects stage: each item is a story of three or four steps, words on the left, 74,680 grains of sand on the right that re-form at every step). A new project needs `workStories[slug]` in `content.js` **and** a `SCENES[slug]` entry with the same number of steps, or the page breaks. A scene returns `p` (x, y, z, tone per grain) and optionally `move` for its first `count` grains; the camera and labels are set per step. The row of projects uses one small picture per slug, `src/site/assets/picks/<slug>.webp` (224×126, transparent, a screenshot of one of its scenes with the background hidden); a project without one shows a plain tile. Rejected: a row of names only. Reports kept on the site are in `public/docs/` and are linked as `docs/<file>` in `links`. `tapereader`'s live week must keep saying that two trades were closed by hand, and `secalign` that it was a team of five. Say so in the text when a scene is made up, and keep limits (three runs, a backtest) next to results.
- Projects and Research were merged on one page: `workContent` in `content.js` joins `projectsContent` and `researchContent`, and `#research` still resolves to Projects.
- Both sand canvases are created inside their effect, not in JSX: StrictMode runs effects twice and a lost WebGL context can't be reused.

**Scroll-linked values must go through `useScrollMap`, not array-form `useTransform`.** On a `useScroll` value, Motion hands array-form transforms to the browser's ScrollTimeline, which mis-maps target offsets (it showed up as ghosted chapters and a wrong hero fade). `useScrollMap` uses a function transform, which stays on the JS path.

Navigation must go through Lenis (`lenis.scrollTo`) when it is running, or its idea of the scroll position drifts from the page's. Anything that should scroll inside a dialog needs `data-lenis-prevent`.

### Content: static file vs. API

Most portfolio content is **static data, not database-backed**, despite what the README claims:

- `src/site/content.js` — everything the page says, in one file: hero, about, experience, education, research, projects, credentials, and `skillColumns` (the six skill areas, the groups on the Skills page). Experience roles carry `start`/`end` (year-month) that set the order and the month counts.
- Skill trails: `Site.jsx` matches each skill against the `technologies` lists of projects, research, and roles (`skillTrails`, loose label match via `skillKey`). On Skills, a matched tool lists where it was used as links, and the same tools' chips elsewhere (`Tools` with `onTool`) jump back and play its pattern. Keep tool names consistent across `content.js` or the trail silently drops.
- Skill logos: `src/site/logos.jsx` maps labels Simple Icons no longer serves to devicon / lobehub CDN logos, or to a generic lucide icon; anything else falls through to `src/components/SkillIcon.jsx`, which maps the label to a `cdn.simpleicons.org` slug via `ICON_SLUGS` and falls back to initials when the label is unmapped or the image 404s. A new skill needs an entry in one of those maps or it renders as initials.

Only **Writing** and **Reading** fetch from the backend, via `src/utils/api.js`.

### Styling system

The portfolio page is styled by `src/site/contour.css` alone: plain CSS, no Tailwind. Colours, type sizes and motion timings are tokens on `:root`; dark mode is `:root[data-theme="dark"]`, saved as `sp-theme` in `localStorage` and applied before first paint by a blocking script in `index.html`. Canvas pieces read their colours from those tokens and re-read them when `data-theme` changes. A component's media queries must come after its base rules in the file; one placed earlier silently loses (that has happened here once).

The blog post page still uses the Tailwind + shadcn setup (`components.json`, `cssVariables: true`, base color slate, JSX not TSX) with hand-authored semantic classes in `@layer components` in `src/styles/globals.css`.

**Tailwind `@apply` gotcha** (blog post page): never put `group` in an `@apply` (it is a marker class Tailwind does not emit). `group-hover:` / `group-data-[state=active]:` variants inside `@apply` are fine, but the bare `group` must live on the JSX `className`. This bit the previous portfolio twice.

### The admin panel

`src/admin/` is a React app with its own design system in `src/styles/admin.css` — deliberately **not** the portfolio's. Dark is the default, light is a persisted `data-theme` toggle on `<html>` (a blocking script in `admin/index.html` applies it before first paint). Layout: persistent sidebar, hash routing (`#/writing/<id>`), Ctrl/Cmd+K command palette.

- `lib/api.js` — the only place that talks to the backend. Holds the token, and on any 401 clears it and fires `AUTH_EXPIRED_EVENT` so the shell can fall back to login from anywhere.
- `lib/useAdmin.js` — `useAsync` (status/abort/reload) backs every screen; also theme, hash routing, toasts.
- `lib/traffic.js` — Overview and Visitors are both worked out here, in the browser's time zone, from one list of people and their visits (`GET /analytics/people`, built by `visitors()` in `backend/app/core/audience.py`; 30 quiet minutes end a visit, renamed sections are mapped in `SECTIONS`). Changing the range asks the server for nothing. A comparison with the period before is shown only if tracking was already running for all of it. Traffic is around 10 visitors a month, so prefer counts and names over percentages and daily lines.
- Addresses can open one item: `#/visitors/<id>`, `#/visitors/left-out`, `#/reading/<book id>`.
- `components/charts.jsx` — hand-built SVG charts. Colours come from the dataviz reference palette, re-validated against these surfaces; categorical use is capped at **three** slots plus "Other", magnitude charts use a single hue, and category charts always carry direct labels (the light-mode aqua step sits below 3:1).
- `screens/` — Overview, Clarity, Visitors, Writing, PostEditor, Reading.

The editor autosaves to `localStorage` under `blog_draft` (new) or `blog_draft:<id>` (existing), debounced at 3s with a 30s floor, plus a `beforeunload` guard. Deleting a post is deferred behind a 6-second undo window; the pending delete is flushed on unmount so it cannot be silently dropped.

### `public/` is not part of the React build

Vite copies `public/` verbatim into `dist/`. It holds the vanilla pages that never touch React:

- `public/resume-pdf.html` — the old PDF viewer (Tailwind CDN + PDF.js). Nothing links to it now; `public/resume.pdf` is the download on the resume page.
- `public/analytics.js` and `public/clarity.js` — standalone copies of the tracking logic for that page, since it cannot import from `src/`. Keep them in sync with `src/utils/analytics.js` and `src/utils/clarity.js`.

Microsoft Clarity (project `y83iybmxln`) loads on the public pages only, never on the admin.

### API base URL is duplicated in three places

Environment detection (localhost → `http://localhost:8000`, else the Vercel URL) is repeated in `src/utils/api.js`, `public/analytics.js`, and `public/admin/config.js`. Changing the production backend URL requires editing all three, plus `ALLOWED_ORIGINS` in `backend/app/core/config.py`.

### The site is served from a subpath — beware root-absolute paths

Pages deploys `shyampatadia/portfolio-website` with no CNAME, so production is **`https://shyampatadia.github.io/portfolio-website/`**, not a domain root. `vite.config.js` sets `base: "./"`, and `Site.jsx` builds its links to public files and blog posts through `import.meta.env.BASE_URL` (`rootAsset`, `postHref`), so they resolve correctly. Anything hardcoding a leading `/` does not:

- Admin pages are recognised by path segment (`isAdminPath` in `src/utils/paths.js`, `is_excluded_page_path` in `audience.py`), because the live path is `/portfolio-website/admin/...`.

Prefer `BASE_URL`-relative links over root-absolute ones, and compare paths with a suffix/contains check rather than `startsWith("/admin")`.

## Backend architecture

Layered, with no ORM — every handler calls Supabase PostgREST directly:

- `app/main.py` — app setup, CORS, mounts each router under `/api`.
- `app/api/` — routers: `auth`, `blog`, `books`, `storage`, `analytics` (`analytics.py` is by far the largest, ~850 lines: tracking writes plus aggregation endpoints).
- `app/core/` — `config.py` (pydantic-settings), `security.py` (JWT + `get_current_user`), `supabase.py`.
- `app/schemas/` — Pydantic request/response models.

**Two Supabase clients, chosen deliberately:** `supabase_client` (anon key) for public reads, `supabase_admin` (service-role key) for writes and anything bypassing RLS. Both are module-level singletons created at import.

**Auth is a single hard-coded admin**, not a user table: `/api/auth/login` compares against `ADMIN_EMAIL`/`ADMIN_PASSWORD` from env (plain string comparison — `verify_password`/`get_password_hash` exist but are unused for login) and issues a JWT carrying a fixed sentinel `user_id` of `00000000-0000-0000-0000-000000000000`, which is what lands in `blog_posts.author_id`. Protect an endpoint with `current_user: dict = Depends(get_current_user)`.

**CORS is environment-split** in `main.py`: production uses exactly `settings.ALLOWED_ORIGINS`; development unions in common local ports plus a regex for any `localhost`/`127.0.0.1` port and `"null"` for `file://`. New production frontend origins go in `ALLOWED_ORIGINS` in `config.py`.

**Supabase tables in use:** `blog_posts`, `books`, `page_views`, `blog_post_views`, `tab_views`, `resume_views`, `blog_reactions`. The schema is managed in Supabase — there are no migrations in this repo.

**Microsoft Clarity** is proxied through `GET /api/analytics/clarity/insights` so `CLARITY_API_TOKEN` never reaches the browser. Clarity allows **10 export calls per project per UTC day** over a **3-day** window, so responses are cached in-process for `CLARITY_CACHE_MINUTES` (default 360) and a stale snapshot is always preferred over burning quota — a 429 falls back to cache rather than erroring. The cache is per-process, so each cold serverless instance costs one call; if that becomes a problem the durable fix is a `clarity_snapshots` table. `normalize_clarity` flattens Clarity's `[{metricName, information: [...]}]` while keeping every original row, so an unmodelled metric still reaches the UI. A **400 with an empty body** is Clarity's way of saying "no data in this window", and is returned as an empty state with a `note`, not an error.

Timestamps that cross the wire from this module are timezone-aware (`datetime.now(timezone.utc)`). Naive UTC serialises without an offset and the browser then reads it as local time — that bug showed up as "fetched 5h ago" for a snapshot seconds old.

### Analytics conventions

**Who counts as a visitor is decided in one place, `app/core/audience.py`, when rows are read.** Every admin number and the count on About go through `audience()`; don't query `page_views` for a statistic directly. It leaves out the owner's browsers, local testing (private address or a local referrer, which marks that visitor id everywhere), declared bots, and hosting networks (`cloud_networks.py`, generated by `scripts/update_cloud_networks.py`; Cloudflare, Akamai and Fastly are left out of it on purpose because iCloud Private Relay uses them). Browsers with the same address and user agent on the same day count once. Rows are never deleted, so a better rule also corrects the past.

- Read tables with `read_all`: Supabase returns at most 1000 rows per request, which used to cut the totals short.
- The tracking endpoints save only requests whose `Origin` is an `https://` entry in `ALLOWED_ORIGINS`. Local development shares the production database, so this is what keeps it out. A new public domain must be added there or nothing is counted.
- The client sends nothing from a local copy, the admin, an automated browser, or a browser marked as the owner's (`src/utils/visits.js`), and waits for three seconds on screen or a real input event. Clarity follows the same rules except the wait. `public/analytics.js` and `public/clarity.js` carry copies: keep them in sync.
- Signing in to the live admin marks that browser as the owner's: `portfolio_owner` in `localStorage`, plus a `page_views` row with the path `/admin/owner`. Visitors has "This is me" for other browsers, and "Left out" shows what isn't counted and why.
- `GET /api/analytics/visitors` is public and returns only the count and the first date.
- `blog_post_views` has no `user_agent` or `ip_address` column; sending one makes the insert fail.

A visitor id is generated once and kept in `localStorage` under `portfolio_visitor_id`. The count is of browsers, so one person with a phone and a laptop is two. Page and blog views are de-duplicated per page load with in-memory `Set`s, tab views with a 1.5s throttle.

## Deployment notes

- `backend/requirements.txt` (local/dev) and `backend/requirements-vercel.txt` (deploy) pin **different versions** of FastAPI, uvicorn, supabase, and pydantic-settings. If a dependency-related bug appears only in production, compare the two.
- Vercel routes every path to `app/main.py`; `ENVIRONMENT=production` is set in `vercel.json`, which is what flips CORS to strict mode.
- Commit messages in this repo follow Conventional Commits (`feat:`, `fix:`).
