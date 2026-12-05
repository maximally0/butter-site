/**
 * Butter — motion and navigation behaviour.
 *
 * One module for every page. It does four things:
 *
 *   1. Scroll reveal. Elements are opted in by selector, not by hand-marking
 *      hundreds of blocks, so a section written next month animates without
 *      anyone remembering to add an attribute. The hidden state lives behind
 *      `html.has-motion`, which this file sets — if it never loads, the page
 *      is simply static and complete.
 *   2. Sticky header state. Adds `.is-stuck` past the first scroll step.
 *   3. Desktop dropdown menus. `aria-expanded` kept in sync, Escape closes and
 *      returns focus, pointer and keyboard both work.
 *   4. The mobile drawer. Opens from the toggle, traps nothing it does not need
 *      to, closes on Escape, on a link, or on resize past the breakpoint.
 *
 * Reduced motion and narrow viewports still get 2-4; they lose only 1.
 */

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const NARROW = 900;

/* -------------------------------------------------------------------------
   1. Scroll reveal
   ---------------------------------------------------------------------- */

/**
 * The order here is the order of the page. Hero copy first so it can be given
 * a load-time stagger, then section furniture, then the blocks that carry body
 * copy. Nested matches are allowed — a plate inside a card reveals first and
 * the card follows it — because the stagger is derived from sibling position.
 */
const REVEAL_TARGETS = [
  '.hero-copy > *',
  '.phero-copy > *',
  '.orb',
  '.sh',
  '.plate',
  '.card',
  '.step',
  '.flow > *',
  '.three > *',
  '.defs > *',
  '.fdef',
  '.ritem',
  '.feature-card',
  '.track-item',
  '.readings > *',
  '.agent',
  '.life-step',
  '.path',
  '.costrow',
  '.keep-list > *',
  '.ctaband .inner > *',
  '.ctaband .wrap > *',
  '.faq details',
].join(',');

function initReveal() {
  const els = [...document.querySelectorAll(REVEAL_TARGETS)];

  // Never hide anything that is not going to be animated again.
  if (!els.length) return;

  root.classList.add('has-motion');

  // Stagger is per sibling group: the fourth card in a row lands 180ms after
  // the first, capped so a long list never feels like it is loading.
  const groupIndex = new Map();
  for (const el of els) {
    const parent = el.parentElement;
    const i = groupIndex.get(parent) ?? 0;
    groupIndex.set(parent, i + 1);
    el.style.setProperty('--rv-d', `${Math.min(i * 60, 240)}ms`);
    el.dataset.rv = '';
  }

  if (reduced.matches) return; // has-motion is set, but CSS zeroes the motion.

  // Entries are already delivered as a batch by the observer, so the class is
  // applied directly. An rAF wrapper here looked tidier and broke the reveals
  // outright: a background tab throttles rAF, so nothing ever revealed.
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -6% 0px', threshold: 0.01 },
  );

  for (const el of els) io.observe(el);

  // Safety net: an observer that fails to fire (fast scroll, restored scroll
  // position, print) must not leave text invisible. This has bitten the site
  // once already, which is why it is here rather than in a comment.
  window.setTimeout(() => {
    for (const el of els) {
      if (!el.classList.contains('is-in')) el.classList.add('is-in');
    }
  }, 2600);
}

/* -------------------------------------------------------------------------
   2. Sticky header
   ---------------------------------------------------------------------- */

function initHeader() {
  const nav = document.querySelector('.nav');
  if (!nav) return;

  let ticking = false;
  const apply = () => {
    nav.classList.toggle('is-stuck', window.scrollY > 6);
    ticking = false;
  };

  window.addEventListener(
    'scroll',
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(apply);
    },
    { passive: true },
  );

  apply();
}

/* -------------------------------------------------------------------------
   3. Desktop dropdowns
   ---------------------------------------------------------------------- */

function initDropdowns() {
  const items = [...document.querySelectorAll('.navlinks .ni')].filter(
    (item) => item.querySelector('.panel'),
  );

  if (!items.length) return;

  // Escape closes the panel and returns focus to its trigger — but focusing
  // the trigger fires `focusin`, which opens the panel again. This flag breaks
  // that loop for the one interaction where focus is being handed back.
  let suppressFocusOpen = false;

  const closeAll = (except) => {
    for (const item of items) {
      if (item === except) continue;
      item.classList.remove('is-open');
      item.querySelector('button')?.setAttribute('aria-expanded', 'false');
    }
  };

  for (const item of items) {
    const button = item.querySelector('button');
    const panel = item.querySelector('.panel');
    if (!button || !panel) continue;

    if (!panel.id) panel.id = `menu-${Math.random().toString(36).slice(2, 8)}`;
    button.setAttribute('aria-controls', panel.id);
    button.setAttribute('aria-expanded', 'false');

    const open = () => {
      closeAll(item);
      item.classList.add('is-open');
      button.setAttribute('aria-expanded', 'true');
    };

    const close = (returnFocus) => {
      item.classList.remove('is-open');
      button.setAttribute('aria-expanded', 'false');
      if (returnFocus) button.focus();
    };

    button.addEventListener('click', () => {
      if (item.classList.contains('is-open')) close(false);
      else open();
    });

    // Pointer users get hover, keyboard users get focus, both keep ARIA true.
    item.addEventListener('mouseenter', open);
    item.addEventListener('mouseleave', () => {
      if (!item.contains(document.activeElement)) close(false);
    });
    item.addEventListener('focusin', () => {
      if (!suppressFocusOpen) open();
    });
    item.addEventListener('focusout', (event) => {
      if (!item.contains(event.relatedTarget)) close(false);
    });

  }

  // Escape is handled at the document, not on the item: once a panel is open
  // by hover, focus is still on the page body, so an item-scoped listener
  // never sees the key.
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const open = items.find((item) => item.classList.contains('is-open'));
    if (!open) return;
    const button = open.querySelector('button');
    open.classList.remove('is-open');
    button?.setAttribute('aria-expanded', 'false');
    // Handing focus back must not be read as "reopen the menu".
    suppressFocusOpen = true;
    button?.focus();
    window.setTimeout(() => {
      suppressFocusOpen = false;
    }, 150);
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.navlinks .ni')) closeAll();
  });
}

/* -------------------------------------------------------------------------
   4. Mobile drawer
   ---------------------------------------------------------------------- */

function initDrawer() {
  const toggle = document.querySelector('.nav-toggle');
  const drawer = document.getElementById('mobile-nav');
  if (!toggle || !drawer) return;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    drawer.hidden = !open;
    document.body.classList.toggle('nav-open', open);
    if (open) {
      // Move focus into the drawer so the next Tab continues inside it.
      drawer.querySelector('a, button')?.focus({ preventScroll: true });
    }
  };

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });

  drawer.addEventListener('click', (event) => {
    if (event.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (toggle.getAttribute('aria-expanded') === 'true') {
      setOpen(false);
      toggle.focus();
    }
  });

  // The drawer is a small-screen pattern only; leaving it open across a
  // breakpoint change would strand an overlay over the desktop layout.
  const mq = window.matchMedia(`(max-width: ${NARROW - 1}px)`);
  mq.addEventListener('change', (event) => {
    if (!event.matches) setOpen(false);
  });
}

/* ---------------------------------------------------------------------- */

function boot() {
  initHeader();
  initDropdowns();
  initDrawer();
  initReveal();

  // A reduced-motion switch mid-session should not leave anything mid-reveal.
  reduced.addEventListener('change', () => {
    for (const el of document.querySelectorAll('[data-rv]')) el.classList.add('is-in');
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
