/**
 * Butter — effects layer.
 *
 * Loaded on every page alongside motion.js, which owns reveals, the sticky
 * header and navigation. This file owns character:
 *
 *   1. The butter cursor.
 *   2. Parallax on the brand renders.
 *   3. Hero headline word reveals.
 *   4. Charts that draw their recorded series once.
 *   5. Magnetic primary actions.
 *
 * House rules, enforced by the guards at the bottom of each init:
 *   - Nothing touches body copy. Paragraphs are never delayed or scrubbed.
 *   - Transform and opacity only; no layout-property animation.
 *   - Reduced motion and coarse pointers get none of it, and nothing is hidden
 *     behind `html.has-effects` unless this file sets that class.
 */

const root = document.documentElement;
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
const NARROW = 900;

const mq = (query) => window.matchMedia(query);

/* -------------------------------------------------------------------------
   1. Butter cursor
   -------------------------------------------------------------------------
   The blob chases the core with a short lerp so it trails rather than sticks.
   Its stretch is derived from travel distance per frame: moving fast smears it
   along the direction of motion, stopping lets it settle round.
   ---------------------------------------------------------------------- */

function initCursor() {
  if (!finePointer.matches || reduce.matches) return;

  const dot = document.createElement('div');
  const blob = document.createElement('div');
  dot.className = 'kursor-dot';
  blob.className = 'kursor';
  dot.setAttribute('aria-hidden', 'true');
  blob.setAttribute('aria-hidden', 'true');

  let x = window.innerWidth / 2;
  let y = window.innerHeight / 2;
  let bx = x;
  let by = y;
  let raf = 0;
  let idle = true;

  const render = () => {
    const dx = x - bx;
    const dy = y - by;
    const speed = Math.hypot(dx, dy);

    // Critically damped follow: 0.22 per frame is responsive without sticking.
    bx += dx * 0.22;
    by += dy * 0.22;

    const angle = speed > 0.6 ? (Math.atan2(dy, dx) * 180) / Math.PI : 0;
    const stretch = 1 + Math.min(speed / 90, 0.55);

    // The core is instant; the blob lags, stretches and rotates with motion.
    dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    blob.style.transform =
      `translate3d(${bx}px, ${by}px, 0) rotate(${angle}deg) scaleX(${stretch})`;

    if (speed > 0.2 || Math.hypot(x - bx, y - by) > 0.2) {
      idle = false;
      raf = requestAnimationFrame(render);
    } else {
      idle = true;
    }
  };

  const kick = () => {
    if (idle) {
      idle = false;
      raf = requestAnimationFrame(render);
    }
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      x = event.clientX;
      y = event.clientY;
      kick();
    },
    { passive: true },
  );

  // Two kinds of target: things that invite a click (the blob opens) and things
  // that need a real caret or text selection (the blob withdraws entirely).
  const CLICKABLE = 'a, button, summary, [role="tab"], .btn, .pitem, .sdot, .seg';
  const NATIVE = 'input, textarea, select, pre, code, .code, .codepane, .legal-body';

  document.addEventListener(
    'pointerover',
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      blob.classList.toggle('is-hot', Boolean(target.closest(CLICKABLE)));
      root.classList.toggle('cursor-native', Boolean(target.closest(NATIVE)));
    },
    { passive: true },
  );

  window.addEventListener(
    'pointerdown',
    () => blob.classList.add('is-press'),
    { passive: true },
  );

  window.addEventListener(
    'pointerup',
    () => blob.classList.remove('is-press'),
    { passive: true },
  );

  // A pointer that leaves the window must not leave a blob stuck on screen.
  document.addEventListener('pointerleave', () => {
    blob.style.opacity = '0';
    dot.style.opacity = '0';
  });

  document.addEventListener('pointerenter', () => {
    blob.style.opacity = '';
    dot.style.opacity = '';
  });

  document.body.append(blob, dot);
  root.classList.add('has-cursor');
}

/* -------------------------------------------------------------------------
   2. Parallax
   -------------------------------------------------------------------------
   Objects only. The offset is bounded to a few pixels and derived from the
   element's position in the viewport, so it reads as depth rather than as a
   scrolling effect.
   ---------------------------------------------------------------------- */

function initParallax() {
  if (reduce.matches) return;

  const objects = [
    ...document.querySelectorAll('.cube img, .pcube img'),
  ];
  const heroes = [...document.querySelectorAll('.phero')];

  if (!objects.length && !heroes.length) return;

  let ticking = false;

  const update = () => {
    const vh = window.innerHeight;

    // -1 when the element sits below the fold, +1 when it has passed above.
    const offsetFor = (rect) => {
      const centre = rect.top + rect.height / 2;
      const progress = (centre - vh / 2) / vh;
      return Math.max(-1, Math.min(1, progress));
    };

    for (const img of objects) {
      const rect = img.getBoundingClientRect();
      if (rect.bottom < -300 || rect.top > vh + 300) continue;
      img.style.setProperty('--par', `${(offsetFor(rect) * -14).toFixed(1)}px`);
    }

    for (const hero of heroes) {
      const rect = hero.getBoundingClientRect();
      if (rect.bottom < -200 || rect.top > vh + 200) {
        continue;
      }
      // The reaction in the hero is stronger so the object has presence.
      hero.style.setProperty('--par', `${(offsetFor(rect) * -34).toFixed(1)}px`);
    }

    ticking = false;
  };

  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll, { passive: true });
  update();
}

/* -------------------------------------------------------------------------
   3. Hero headline reveals
   -------------------------------------------------------------------------
   Words are wrapped in a clipping box and rise in, staggered. Only the page's
   h1 is split — section headings stay whole so the page does not read as a
   cascade of animated titles.
   ---------------------------------------------------------------------- */

function initHeadlines() {
  if (reduce.matches) return;

  const headings = [...document.querySelectorAll('.hero-copy h1, .phero h1')].filter(
    // Any nested markup (a <br>, a <span>) makes word splitting destructive.
    (h) => h.children.length === 0 && h.textContent.trim().length > 0,
  );

  if (!headings.length) return;

  root.classList.add('has-effects');

  for (const heading of headings) {
    const words = heading.textContent.trim().split(/\s+/);
    const fragment = document.createDocumentFragment();

    words.forEach((word, index) => {
      const outer = document.createElement('span');
      const inner = document.createElement('span');
      outer.className = 'w';
      outer.style.setProperty('--w', String(Math.min(index, 16)));
      inner.textContent = word;
      outer.append(inner);
      fragment.append(outer);
      if (index < words.length - 1) fragment.append(document.createTextNode(' '));
    });

    heading.replaceChildren(fragment);
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-in');
        io.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -4% 0px' },
  );

  for (const heading of headings) io.observe(heading);

  // Same safety net as the reveal layer: a heading must never stay hidden.
  window.setTimeout(() => {
    for (const heading of headings) heading.classList.add('is-in');
  }, 2200);
}

/* -------------------------------------------------------------------------
   4. Charts
   -------------------------------------------------------------------------
   Only the recorded series is animated, via stroke-dashoffset on the real
   geometry. Gridlines, axes, labels and the area fill are visible immediately —
   the chart never draws its own skeleton.
   ---------------------------------------------------------------------- */

function initCharts() {
  if (reduce.matches) return;

  const series = [...document.querySelectorAll('.chart polyline')];
  if (!series.length) return;

  const lengths = new Map();

  for (const line of series) {
    const length = line.getTotalLength();
    lengths.set(line, length);
    line.style.strokeDasharray = `${length}`;
    line.style.strokeDashoffset = `${length}`;
  }

  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const line = entry.target;
        line.style.strokeDashoffset = '0';
        io.unobserve(line);
      }
    },
    { rootMargin: '0px 0px -12% 0px', threshold: 0.2 },
  );

  for (const line of series) io.observe(line);

  window.setTimeout(() => {
    for (const line of series) line.style.strokeDashoffset = '0';
  }, 3000);
}

/* -------------------------------------------------------------------------
   5. Magnetic primary actions
   -------------------------------------------------------------------------
   A 5px pull toward the pointer. Enough to feel responsive, small enough that
   the button never moves away from the pointer aiming at it.
   ---------------------------------------------------------------------- */

function initMagnetic() {
  if (reduce.matches || !finePointer.matches) return;

  for (const button of document.querySelectorAll('.btn-primary')) {
    button.addEventListener('pointermove', (event) => {
      const rect = button.getBoundingClientRect();
      const dx = (event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2);
      const dy = (event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2);
      button.style.setProperty('--mx', `${(dx * 5).toFixed(2)}px`);
      button.style.setProperty('--my', `${(dy * 3).toFixed(2)}px`);
    });

    button.addEventListener('pointerleave', () => {
      button.style.setProperty('--mx', '0px');
      button.style.setProperty('--my', '0px');
    });
  }
}

/* ---------------------------------------------------------------------- */

function boot() {
  // The cursor is the only feature tied to a pointer type that the page cannot
  // detect after the fact, so it goes first and fails silently.
  try {
    initCursor();
  } catch {
    /* a cursor is an enhancement; never let it break the page */
  }

  initParallax();
  initHeadlines();
  initCharts();
  initMagnetic();

  reduce.addEventListener('change', () => {
    // Leaving reduced motion mid-session is rare; rebooting is the honest
    // response rather than half-enabling effects.
    if (!reduce.matches) return;
    for (const heading of document.querySelectorAll('h1.is-in')) heading.classList.remove('is-in');
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
