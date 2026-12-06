# Butter — production readiness audit

Audit of the built site against what a launch actually needs: keyboard access,
contrast, structured semantics, motion behaviour, layout stability, discovery
metadata and deployment configuration.

Method: every page rendered in Chrome at 1440 and 390, measured with axe-core
(wcag2a / wcag2aa / best-practice) through a real browser, plus direct computed
style and geometry probes. Findings below are measured, not inferred.

## Result summary

| Check | Before | After |
|---|---|---|
| Serious contrast violations (axe) | 55 nodes | 0 |
| Landmark violations | 4 (`region`, `complementary`, `unique`) | 0 |
| Scroll reveals left invisible after full scroll | 46 of 52 | 0 |
| Cumulative layout shift at load | 0.895 | 0.068 |
| Pages building | 7 | 9 |
| Internal links to non-existent routes | 1 | 0 |
| Third-party requests at runtime | 0 | 0 |

One moderate, best-practice finding remains: `heading-order` in the opportunity
panel on the homepage, where an `<h4>` follows an `<h2>` with no `<h3>` between
them. It is recorded under "Known remaining" rather than silently dropped.

---

## What was actually wrong

### 1. Contrast failures were in the markup, not the tokens

Darkening the metadata token moved nothing, because the product mockups were
authored with **inline `color:` values** — `#9A8D77`, `#B0A48C`, `#8A7D66`,
`#8A7A5E` — that never referenced a token. 55 elements were failing at ratios
from 2.35:1 to 4.35:1, and a further 49 declarations in the stylesheets carried
the same values on classes.

Rather than hand-editing a few hundred declarations (and reintroducing the drift
on the next page), the mapping now lives in `vite.config.js` as `htmlNormalize`:
it rewrites standalone `color:` values in both markup and CSS to
`var(--faint)`, `var(--on-butter)` or `var(--faint-inv)`. Decorative uses —
borders, dots, `background-color` — are untouched, so nothing moved except small
text getting darker.

Three tokens were needed because one cannot be legible on every ground:

| Token | Value | Measured on |
|---|---|---|
| `--faint` | `#655A48` | cream 6.0:1 · white 5.5:1 · shade 5.3:1 · butter wash 5.1:1 |
| `--on-butter` | `#59450A` | butter fill 6.4:1 |
| `--faint-inv` | `#A99A80` | code pane `#241E15` 5.4:1 |

### 2. There was no motion layer at all

The redesign shipped with none, while `responsive.css` still carried a rule that
disabled one. `src/scripts/motion.js` + `src/styles/motion.css` now provide:

- **Scroll reveal** with per-sibling stagger (60ms steps, capped at 240ms), on
  `IntersectionObserver`, 680ms duration.
- **Hero entrance** — the copy enters on load in sequence; the butter render
  settles with a slight scale.
- **Sticky header** that turns into chrome (blur, hairline, shadow) past 6px.
- **Micro-interactions** — plate and card lift, row nudge, button press.

Three rules govern it, in priority order: content is never owned by JavaScript
(the hidden state only exists once `html.has-motion` is set, so no script means a
static, complete page); nothing animates longer than 680ms; `prefers-reduced-motion`
removes all of it. A 2600ms safety net forces anything still hidden to visible.

### 3. Navigation below 900px was an interim pattern

The audit's own recommendation was followed: the scrollable pill row is replaced
by a real disclosure menu — `.nav-toggle` plus an `#mobile-nav` drawer holding 17
links grouped by section. `aria-expanded` is maintained, focus moves into the
drawer, Escape closes and returns focus, links close it, and crossing the
breakpoint closes it so an overlay can't strand over the desktop layout. The old
row survives only as a `html:not(.has-motion)` no-JS fallback.

### 4. Four bugs found by testing the fixes

Worth recording, because each one was invisible to reading the code:

1. **Cascade order** — the base `.nav-toggle { display: none }` was written after
   the media query that shows it. Equal specificity, later wins: the toggle was
   invisible on every phone.
2. **`requestAnimationFrame` inside an IntersectionObserver callback** — a
   background tab throttles rAF, so 46 of 52 blocks never revealed. Entries are
   already batched; the class is now applied directly.
3. **Escape reopened the menu it had just closed** — returning focus to the
   trigger fired `focusin`, which opened the panel again. Guarded for that one
   interaction, and `:focus-within` was dropped from the CSS so a *closed* panel
   can no longer paint while its trigger is focused.
4. **Dev and production disagreed** — the CSS pass matched `id.endsWith('.css')`,
   which silently skipped every stylesheet in dev (`...css?direct`). Production
   was correct while local was not, the worst direction to have it wrong.

### 5. Layout shift from the scroll lock

`body.nav-open { overflow: hidden }` removed the scrollbar and shifted the page
sideways on open. `html { scrollbar-gutter: stable }` reserves the space at all
times; CLS fell from 0.895 to 0.068.

---

## What was added for launch

- **`netlify.toml`** — build command, publish dir, cache policy (hashed assets and
  fonts immutable, HTML revalidating), security headers, branded 404. Pretty URLs
  must stay enabled: every internal link is extensionless.
- **`404.html`** — on-brand, with the eight destinations worth reaching.
- **`legal.html`** — privacy, terms, security, status and contact in one page with
  a sticky on-page index. It states plainly what the site does today (no cookies,
  no analytics, no third-party requests) and says the full policies are being
  prepared. No certification, compliance or SLA claim is made anywhere.
- **SEO** — canonical, Open Graph, Twitter and Organization/SoftwareApplication
  JSON-LD on all nine pages; `sitemap.xml` (8 URLs, 404 excluded) and `robots.txt`
  generated/normalised from the same page list the build uses.
- **Semantics** — announcement strip is a labelled region, the plate navigation
  rail is no longer an `aside` nested inside `main`, and duplicate workspace
  landmarks are disambiguated.

---

## Known remaining

| Item | Why it is not done |
|---|---|
| `heading-order` (1 moderate) | Present on the homepage, optimization and pricing: an `<h4>` follows an `<h2>`. Raising the level means restyling the affected blocks, so it wants a visual review rather than a find-and-replace |
| Blog and Docs | Not written. Resources points at the homepage section and Documentation points at `/developers`; both become real routes when the pages exist |
| `SITE_URL = https://butter.example` | Placeholder; canonical, sitemap and JSON-LD all derive from it |
| `https://github.com/` | Placeholder repository URL |
| Provider coverage table | Must be verified against real support before publication |

## Verifying in one pass

1. `npm run build` — 9 pages, `sitemap.xml 8 pages`, no warnings.
2. `npm run dev`, open the homepage: scroll the full page — no block stays
   invisible; the header turns sticky-chrome at the top of the scroll.
3. Keyboard only: Tab to *Product*, Return opens it, Escape closes it and focus
   returns to the trigger.
4. At 390px: the toggle opens the drawer, Escape closes it, the page behind does
   not scroll, and the layout does not jump.
5. With *Reduce motion* enabled at OS level: nothing animates, everything is
   visible immediately.

---

## Round two — remaining pages, social card, responsive images

### Three pages closed the navigation

`/developers`, `/integrations` and `/about` were built against the existing
component vocabulary rather than new markup, so they inherit the type scale,
tables, plates and accordions already in `components.css`. Each has one job:

- **Developers** — the five objects (prompt, answer, citation, opportunity,
  action) as cards, then the same data through API / MCP / GitHub in working
  tabs, then access, delivery and self-hosting requirements as tables. No
  invented endpoints, flags or commands: the page states the shape of the data
  and says the repository holds the specification.
- **Integrations** — the coverage matrix with four real states (available, in
  review, planned, not supported), what Butter reads on your site and what
  happens when an input is missing, and how to add an adapter. The one engine
  whose coverage is unverified is labelled in review and excluded from the
  numbers rather than folded in.
- **About** — what changed, five principles, and a section on what the product
  does not do. No invented team, funding, history or customer story.

### The anchors those pages made obsolete

Seven `/#section` anchors still pointed at homepage sections for content that now
has its own route. They are rewritten at build time (`ROUTE_MAP` in
`vite.config.js`) to `/monitoring`, `/research`, `/optimization`, `/execution`,
`/developers`, `/integrations` and `/about`. `/#resources` and `/#faq` are kept
deliberately: those sections exist only on the homepage, so the hash is correct.

### Social card

`og-card.html` is the source artwork, rendered once at exactly 1200×630 through
the browser and saved as `public/images/og-card.png` — so the card uses the real
typefaces rather than an approximation. The render's white studio ground sat a
shade cooler than the cream card and showed as a rectangle, so it is composited
with `mix-blend-mode: multiply`. The page is `noindex` and excluded from the
sitemap; every page now declares `og:image` with width, height and alt.

### Responsive images

`npm run images` (`scripts/images.mjs`, sharp) emits 800px and 1400px variants
and reports intrinsic dimensions. Every `<img>` now declares `width`/`height`,
a `srcset` with `sizes`, and the two above-the-fold renders use
`fetchpriority="high"` instead of `loading="lazy"`. The 2560×1440 ribbon was the
worst case; a phone now takes the 800px file.

### Verification after round two

| Check | Result |
|---|---|
| Pages built / in sitemap | 11 / 11 (404 and the card source excluded) |
| Horizontal overflow, 11 pages × 1440 / 390 | 0 |
| Clipped without a scroll container | 0 |
| Broken internal links across 12 routes | 0 |
| Pages with exactly one `<h1>` | 11 of 11 |
| Images missing `srcset` or dimensions | 0 |
| Tab panels switched by click and arrow keys | Pass |
| Console errors during the sweep | 0 |

---

## Round three — character layer and per-page signatures

The complaint was that eleven pages read as one page, and that the site was too quiet for a
brand made of melting butter. Both were true: only the homepage opened with an object, and
the motion vocabulary was a single fade-up applied to fifty-two blocks.

### What was added

**A butter cursor.** A small ink core with a buttery blob trailing it, which stretches along
the direction of travel and settles round when the pointer stops. Over anything clickable the
blob opens as if pressed into soft fat; over text, code and form controls it withdraws and the
native caret returns — a missing text caret is a real usability failure, not a style choice.
Fine pointers only.

**Per-route signature objects.** Nine new renders (melt flow, swirl, layered slices, embossed
stamp, charcoal plate, cube grid, single drip, pool ripple, splash) were generated and
self-hosted. `<body data-page="…">` is injected by the SEO plugin at build time, and one CSS
rule per route selects the render that leads that hero. Eleven pages look different without
eleven copies of the same markup.

The first attempt failed visibly: the renders were shot on warm tan grounds, so
`mix-blend-mode: multiply` removed nothing and each object sat in a hard-edged rectangle, like
a pasted photo. A feathered `mask-image` dissolves the edge into the page regardless of the
ground colour. The charcoal render is the deliberate exception — it cannot be multiplied into
cream, so it is presented as a mounted plate.

**Motion.** Hero headlines rise word by word out of clipping boxes; recorded chart series draw
with `stroke-dashoffset` on their real geometry (axes, gridlines and labels are present from
the first frame); the brand renders parallax within a bounded 14–34px and drift slowly while in
view; primary actions pull 5px toward the pointer with a sheen sweep. The homepage landscape
band carries a large faint splash behind its four-column proof.

### What was deliberately not done

The design gate that ran first warned against cursor-following blobs, tilting screenshots,
stacked surface effects and default grain, and it was right about the last three. There is no
tilt on any plate or code pane, no grain overlay, and no second shadow recipe. Body copy is
never scrubbed, dimmed or staggered — a page where every paragraph fades up is the tell the
gate names, and the site already had too much of it.

### Verification

| Check | Result |
|---|---|
| Overflow and clipped content, 11 pages × 1440 / 390 | 0 |
| Console errors during the sweep | 0 |
| Cumulative layout shift at load | 0.006 |
| Signature object hidden below 1150px (text never covered) | Confirmed |
| Cursor suppressed over text, code and inputs | Confirmed |
| Reveals still complete after a full scroll | 52 of 52 |
