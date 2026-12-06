# Butter — marketing site

The public site for Butter, an open-source AI discovery, visibility and optimization
platform. Eleven pages, built with Vite and hand-written CSS. No framework and no CSS
utility library: the design system is a set of custom properties plus a small component
vocabulary.

Everything here is static HTML. There is no server, no client-side router and no
third-party request at runtime — fonts, icons and images are served from this repository.

## Status

Eleven pages build and pass a measured QA sweep: no horizontal overflow at 1440 or 390,
no clipped content, no broken internal links, one `<h1>` per page, and zero serious
accessibility violations. The evidence is in [`docs/`](docs/):

- [`docs/production-readiness.md`](docs/production-readiness.md) — accessibility, motion,
  metadata and deployment audit, with before/after measurements
- [`docs/responsive-audit.md`](docs/responsive-audit.md) — the responsive correction layer
  and the defects it fixed

Two pages are not written yet: **Blog** and **Docs**. Resources therefore points at the
homepage section that carries that content, and Documentation points at `/developers`.

## Quick start

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # → dist/
npm run preview   # serve the production build
```

Optional maintenance scripts:

```bash
npm run vendor    # re-download the self-hosted fonts and trimmed Remix Icon
npm run images    # regenerate responsive image variants and report their dimensions
```

Node 22 (see `.nvmrc`).

## Pages

| Route | Source | What it is |
|---|---|---|
| `/` | `index.html` | Homepage — hero plate, discovery landscape, four modules, engine coverage, developer surfaces, open source, implementation, FAQ |
| `/product` | `product.html` | How the four modules fit together |
| `/monitoring` | `monitoring.html` | What is tracked and what each reading means |
| `/research` | `research.html` | How a run works, the agents, the evidence |
| `/optimization` | `optimization.html` | How findings become a ranked plan |
| `/execution` | `execution.html` | How a change leaves the building |
| `/developers` | `developers.html` | Data model, API, MCP, Git delivery, self-hosting |
| `/integrations` | `integrations.html` | Engine coverage and what each one returns |
| `/about` | `about.html` | What changed, the principles, what the product does not do |
| `/pricing` | `pricing.html` | Open source vs implementation |
| `/legal` | `legal.html` | Privacy, terms, security, status, contact |
| — | `404.html` | Not found |
| — | `og-card.html` | Source artwork for the 1200×630 social card (`noindex`, excluded from the sitemap) |

## Layout

```
*.html                       One file per route
src/partials/                Shared chrome, inlined at build time
  head-assets.html           Fonts, icons, stylesheets, motion entry
  header.html                Announcement strip, navigation, mobile drawer
  footer.html                Footer
src/scripts/motion.js        Reveals, sticky header, dropdowns, mobile drawer
src/scripts/effects.js       Butter cursor, parallax, headline split, chart draw-on
src/styles/
  fonts.css                  @font-face for the self-hosted families
  icons.css                  Trimmed Remix Icon
  tokens.css                 THE design system: colour, type, spacing, reset, buttons
  layout.css                 Strip, navigation, footer
  components.css             Product-UI vocabulary: plates, tables, chips, panels, FAQ
  motion.css                 Reveal states, sticky header, micro-interactions
  effects.css                Per-route signature objects, cursor, parallax, chart draw
  responsive.css             All breakpoint behaviour, in one file
  pages/home.css             Marketing compositions
  pages/product.css          Product-page compositions (shared by several pages)
  pages/module.css           Module-page vocabulary
  pages/pricing.css          Commercial comparison and cost ledger
  pages/legal.css            Legal page and 404
scripts/
  vendor-assets.mjs          Downloads fonts and the icon font into public/
  images.mjs                 Emits responsive image variants with sharp
public/                      Fonts, images, favicon, robots.txt
docs/                        Audits
vite.config.js               Partials, SEO, normalisation, sitemap
netlify.toml                 Build, cache policy, headers, 404
```

## How it is built

**Markup is plain HTML.** Pages are written by hand; shared chrome is included with
`<!-- include: name.html -->` and inlined at build time. A missing partial fails the
build instead of rendering an empty header.

**Cross-cutting concerns are build plugins**, not repeated markup. `vite.config.js` holds
four of them:

| Plugin | What it does | Why at build time |
|---|---|---|
| `htmlPartials` | Inlines `src/partials/*` | One header and footer, no copy-paste drift |
| `htmlNormalize` | Rewrites legacy inline ink colours to tokens, retires anchors that predate real routes, fixes two landmark structures | Seven pages were authored before the token pass; doing this once beats 300 hand edits |
| `htmlSeo` | Adds canonical, Open Graph, Twitter and JSON-LD to every page, reading each page's own `<title>` and description | The social copy can never disagree with the document |
| `sitemap` | Writes `dist/sitemap.xml` from the same page list the build uses | A new page cannot be forgotten |

**Rules that keep it maintainable**

- Tokens are the only place a raw value lives. No hex colour, font family, radius or
  shadow is written in a component stylesheet; everything reads from `tokens.css`.
- Breakpoints live in `responsive.css`. Component files describe the desktop shape only.
  There is exactly one file to reason about when a page breaks at 900px.
- No fixed pixel grid tracks. Use `minmax(0, 1fr)`, and give the leaf element that can
  overflow — a table, a code block — its own `overflow-x: auto`.
- Product screenshots are HTML, not images. Every dashboard is real markup and
  hand-authored SVG, so it stays crisp, selectable and responsive. Sample data is labelled
  `Sample data` and belongs to one fictional workspace across every page.
- Motion never owns content. The reveal's hidden state only exists once `motion.js` sets
  `html.has-motion`, so a failed bundle leaves complete, static pages. A 2600ms safety net
  forces anything still hidden to visible.
- Every route has a signature. `<body data-page="…">` is added at build time and selects
  which butter render leads that page's hero, so eleven pages read as eleven pages without
  eleven copies of the same markup. Only objects move: the renders drift and parallax, the
  first heading of a hero reveals word by word, charts draw their recorded series once.
  Body copy is never animated, and all of it is off under `prefers-reduced-motion`.

## Deployment

Static output in `dist/`. `netlify.toml` sets the build, long-lived caching for hashed
assets and fonts, short caching for HTML, security headers and the branded 404.

**The rewrites in `netlify.toml` are load-bearing.** Every internal link is extensionless
(`/pricing`), and because asset post-processing is switched off, Netlify's pretty-URL pass is
off with it. Without the explicit `200` rewrites near the bottom of that file, every route
except `/` falls through the 404 catch-all. **Add a row there when you add a page** — the
sitemap plugin knows which pages exist, but it cannot teach the host to serve them.

`SITE_URL` in `vite.config.js` is the production origin
(`https://meltingbutter.paramam.works`); canonical tags, the sitemap, `robots.txt` and
JSON-LD are all derived from it, so it is the one place a domain change touches.

## Assets and licences

- Typefaces are self-hosted and unmodified: **Bricolage Grotesque**, **Schibsted Grotesk**
  and **IBM Plex Mono**, each under the SIL Open Font License 1.1.
- Icons are a trimmed build of **Remix Icon**, under the Apache License 2.0.
- The butter renders in `public/images/` are original artwork for this project.

## Known gaps

- **Heading order** — `<h4>` follows `<h2>` on the homepage, `/optimization` and
  `/pricing`. A best-practice axe finding; raising the level means restyling those blocks.
- **Blog and Docs** — not written. Nav points at the homepage section and `/developers`.
- **GitHub links** — the `View GitHub` CTAs still point at `https://github.com/`. This
  repository is the website, not the platform; point them at the product repository once
  it exists.
- **Engine coverage** — the table on `/integrations` records mixed availability
  deliberately and must be re-verified against the real product before publication.
- **Sample data** — every figure in the product interfaces belongs to one fictional
  workspace and is labelled as sample. It is not a measurement of any real brand.

## Licence

[MIT](LICENSE) © 2026 Butter contributors
