# Butter — responsive audit and correction layer

Audit of the nine Butter design pages at the three design-system breakpoints, with the
measured defects, their causes, and the corrections now shipped as
[`src/styles/responsive.css`](../src/styles/responsive.css).

Breakpoints tested: **1150px** (tablet landscape), **900px** (tablet portrait), **640px** (phone),
plus **390px** as the reference phone viewport, against a **1440px** desktop baseline.

## Method

Each page was rendered from the canvas preview endpoint and measured in a real browser at every
width. The checks that produced the findings below:

- `document.documentElement.scrollWidth` vs `window.innerWidth` — page-level horizontal overflow.
- Every element's `getBoundingClientRect().right` beyond the viewport, **excluding elements inside a
  scrollable ancestor** so genuine overflow is separated from intentional rails.
- Computed `grid-template-columns` of the application shell and section headers.
- Presence of a menu trigger versus `display:none` navigation.
- Count of blocks still at `opacity: 0` after a scroll pass — the reveal-animation dependency.
- Table widths against their containers.

## Result summary

| Page | 390px document width | Verdict before |
|---|---|---|
| Homepage · The Product on Display | 457 | overflow |
| Homepage · Follow the Evidence | 435 | overflow |
| Homepage · The Work Gets Reviewed | 459 | overflow |
| Product Overview | 570 | overflow |
| Monitoring | 533 | overflow |
| Execution | 530 | overflow |
| Pricing | 462 | overflow |
| Research | 375 | clean |
| Optimization | 375 | clean |

Viewport width is 390px, so anything above 390 means the page pans sideways.

---

## P0 — defects that make the page unusable at that width

### R2 · Navigation disappears below 900px

**Where:** all nine pages.
**Evidence:** `.navlinks` computes to `display: none` at 900 and 640, and no node contains a menu
button, panel or any mobile navigation element (probe returned `hasBurger: false` on every page).
**Effect:** below 900px a visitor can reach only the logo and the two hero CTAs. Product, pricing,
developers and every subpage become unreachable.
**Fix:** the primary links become one horizontally scrollable row of pill buttons beneath the logo
and CTAs. Nothing is hidden. This is a markup-free interim pattern — a real disclosure menu needs a
`<button class="nav-toggle">` and a panel, at which point the `.navlinks` row rules are deleted.

### R3 · Section header description column never collapses

**Where:** Pricing, Product Overview, Monitoring, Execution (all use `.sh` / `.phero` + `.desc`).
**Evidence:** at 390px `.desc` still computes to 320–340px wide, positioned after a collapsed first
column, so its right edge lands at 452–532px — outside the viewport. This is the single largest
contributor to the 462 / 570 / 533 / 530px document widths.
**Effect:** every section's supporting paragraph is clipped, and the whole page pans.
**Fix:** the heading/description grid becomes one column at 900px and `.desc` is set to
`width: auto; max-width: 100%; min-width: 0`.

### R7 · Product tables keep their desktop column count

**Where:** Homepage 1 (`.tbl`, 6 columns, 543px), Execution (`.tbl`, 432px), Homepage 2 (`.tbl`,
396px against a 333px container).
**Evidence:** `.tbl th { white-space: nowrap }` gives each table a 396–543px min-content width inside
a card of roughly 333px.
**Effect:** the table overflows its card and the page, and the trailing columns are unreadable.
**Fix:** the containing plate or card becomes `overflow-x: auto` and the table keeps a 520px floor, so
it scrolls inside its own frame. No column is deleted, so no information is lost.

### R6 · Nav CTAs overflow the phone viewport

**Where:** Product Overview, Monitoring, Execution.
**Evidence:** `.navcta` computes to 310px at 390px because both the outline and filled CTAs stay at
full size.
**Effect:** the primary CTA is pushed past the right edge — the conversion path is partly off-screen.
**Fix:** at 640px the secondary CTA is removed from the bar (it remains in the footer and the menu)
and the primary is reduced to 38px with a 13px label. Book a demo stays the only filled control.

---

## P1 — visible but poor

### R5 · The butter object overlays content once the hero stacks

**Where:** Homepage 1 (`.cube`, `position: absolute`, 352px, `top: -296px`).
**Evidence:** the object stays absolutely positioned when the hero collapses at 900px, so it is
placed relative to the plate rather than the text.
**Effect:** at tablet width it sits over the hero copy and the plate's top edge.
**Fix:** below 900px it becomes a contained 176px block ordered above the plate, so the brand object
still leads without covering anything.

### R8 · Dashboard shelf controls spill

**Where:** Homepage 1, Monitoring.
**Evidence:** `.shelf` is a fixed 82px row with `flex-wrap: wrap` but non-shrinking `.seg` controls;
one `.seg` lands at 429px in a 390px viewport.
**Fix:** the shelf becomes auto-height with wrapping at 640px, and the secondary engine filter is
dropped (it is a duplicate of the provider table below it).

### R9 · Multi-column compositions

**Where:** all pages.
**Evidence:** `.flow` (4-up), `.three` (3-up), `.defs` / `.fdef` (4-up and 5-up), `.rail6` (6-up),
`.fgrid` (5-up), `.modules` (392px + 1fr), `.mon-grid` / `.mon-grid3` / `.agrid` / `.exe`, `.repo-b`,
`.life`, `.exerow`.
**Effect:** at narrow widths these squeeze to unreadable columns rather than restacking.
**Fix:** staged collapse — 1150px for the module rail, 900px to two-up for short items (steps,
definitions, footer) and one-up for anything carrying a paragraph, 640px to one or two-up depending
on item length. Metric cells stay two-up because they are three words and a number.

### R10 · Reveal animation can leave sections blank

**Where:** all pages that use `.rv`.
**Evidence:** 26–29 blocks per page were still at `opacity: 0` after a rapid scroll pass, because
visibility depends on an IntersectionObserver callback or a 2.6s fallback timer.
**Effect:** on a fast scroll or a slow device, whole sections render empty.
**Fix:** below 900px the reveal is dropped entirely (`opacity: 1; transform: none`). Decorative motion
does not get to gate body copy on a phone.

---

## P2 — notes, not defects

- **Type scale holds.** `h1` resolves to 52px (Homepage 1), 44px (Homepage 2), 50px (Homepage 3),
  38–40px (product pages) at 390px. `clamp()` is doing its job; no change made.
- **The app shell already collapses correctly** on the two pages that use it: `.app` goes from
  `206px 1fr` to a single column and `.side` is `display: none`. This behaviour is preserved by R4
  rather than rewritten.
- **Research and Optimization need no structural change.** Both measured 375px at a 390px viewport
  — narrower than the viewport, therefore no overflow. They only inherit the shared nav and grid
  rules.
- **Footer** already collapsed to one column at 640px; R9 keeps it deterministic.

---

## Defects found only after the first pass

Applying the layer and re-measuring surfaced two causes that reading the CSS would not have caught.
Both are recorded because they are the failure modes most likely to recur.

### R13 · Grid children could not shrink

**Where:** Homepage 1 developer section.
**Evidence:** with the layer applied, `.dev` measured 335px wide but computed a single
**437px** track. Grid items default to `min-width: auto`, so the min-content width of the long
monospaced JSON lines inflated the track past its container, and the parent's `overflow: hidden`
then clipped the result. The page reported no overflow — it was hiding the loss instead.
**Fix:** `min-width: 0` on grid and flex children of the section containers, which lets the track
shrink and hands the overflow to the code pane's own scroll container. The track now computes to
335px.

### R14 · Hard-coded pixel grid tracks

**Where:** Homepage 2 (`.slabbody`) and Homepage 3 (`.devbody`).
**Evidence:** each declared a fixed single track instead of a fluid one —
`grid-template-columns: 520px` inside a 339px container, and `439px` inside 335px. Because the
overrun came from the track itself and not from a child, `min-width: 0` had no effect; the parent
clipped the right-hand columns so they were invisible rather than scrollable.
**Fix:** `grid-template-columns: minmax(0, 1fr)` at tablet and below, plus a scrollable wrapper for
the table (`.mtx`, `.ptab`). The stage navigator on Homepage 2 additionally became a scroll row so
its buttons stop extending past the viewport.

The general rule for the rebuild: **no fixed pixel track for content that can exceed the viewport.**
Use `minmax(0, 1fr)` and give the leaf element its own horizontal scroll.

## Verification

The layer was injected into all nine live canvas previews and measured at four widths —
36 combinations, each checked for page overflow, clipped-but-unscrollable content, and whether
navigation is present.

| Check | Before | After |
|---|---|---|
| Page overflow at 390px | 7 of 9 pages | 0 of 9 |
| Page overflow at 640 / 900 / 1150px | 0 | 0 |
| Content clipped with no scroll container | 32 blocks (Homepage 2), 4 (Homepage 3) | 0 |
| Navigation present below 900px | 0 of 9 | 9 of 9 |

Document width now equals the viewport minus the scrollbar at every width
(375 at a 390px viewport, 625 at 640, 885 at 900, 1135 at 1150) on every page.

## Adopting the layer

1. Load the stylesheet after the base page CSS.
2. Replace the interim scrollable nav row with a real disclosure menu when the markup exists: a
   `<button class="nav-toggle" aria-expanded>` plus a `<div class="nav-panel">`, with focus trapping
   and `Escape` to close. Delete the `.navlinks` row rules in R2 at that point.
3. When the layer is folded into the base stylesheet, drop the `!important` flags and merge the
   rules in source order — they exist only because this file sits on top of nine independently
   authored pages.
4. When building new sections, follow the two rules this audit had to correct:
   - Grid and flex children get `min-width: 0` when their content can be wide.
   - Grid tracks use `minmax(0, 1fr)`, never a fixed pixel column, and the leaf element that can
     overflow (table, code block, long URL list) carries `overflow-x: auto`.
5. Two open items need product decisions rather than CSS:
   - **Provider filter duplication.** The shelf's engine filter and the provider breakdown table show
     the same data; on phone one of them should go, and that is a content call.
   - **Dashboard density on phone.** The plates currently scroll horizontally. If the product should
     present a reauthored single-view dashboard at 390px instead (one metric strip plus one analysis
     view), that is a component change, not a layout fix.
