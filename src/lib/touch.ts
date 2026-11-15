import { haptic } from './state.svelte';

const isField = (el: EventTarget | null) => el instanceof Element && !!el.closest('input, textarea, select, [contenteditable]');
const selectable = (el: EventTarget | null) => document.documentElement.dataset.select === '1' && el instanceof Element && !!el.closest('[data-text]');

/** Global guards: no pinch/double-tap zoom, no callouts, no selection outside fields. */
export function installGuards() {
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (e) => { if (!isField(e.target) && !selectable(e.target)) e.preventDefault(); });
  document.addEventListener('dblclick', (e) => { if (!isField(e.target)) e.preventDefault(); }, { passive: false });
  document.addEventListener('selectstart', (e) => { if (!isField(e.target) && !selectable(e.target)) e.preventDefault(); });
  document.addEventListener('dragstart', (e) => e.preventDefault());
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) return e.preventDefault();
    const t = e.target as Element;
    if (!t.closest?.('.scroll') && !isField(t)) e.preventDefault();
  }, { passive: false });
}

/**
 * Keeps the fixed layout in place. iOS scrolls the layout viewport when the system keyboard opens and
 * in-app browsers resize it; after the keyboard closes we scroll back to 0,0 and publish the visible
 * height as --vvh for sheets that hold a text field.
 */
export function installViewport() {
  const root = document.documentElement;
  const vv = window.visualViewport;
  const sync = () => {
    const h = vv ? vv.height : window.innerHeight;
    root.style.setProperty('--vvh', h + 'px');
    root.style.setProperty('--vvt', (vv ? vv.offsetTop : 0) + 'px');
    if (!isField(document.activeElement)) {
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
      if (document.scrollingElement && document.scrollingElement.scrollTop) document.scrollingElement.scrollTop = 0;
    }
  };
  vv?.addEventListener('resize', sync);
  vv?.addEventListener('scroll', sync);
  window.addEventListener('resize', sync);
  window.addEventListener('orientationchange', () => setTimeout(sync, 300));
  window.addEventListener('pageshow', sync);
  window.addEventListener('scroll', () => { if (!isField(document.activeElement)) sync(); }, { passive: true });
  document.addEventListener('focusout', () => setTimeout(sync, 60));
  document.addEventListener('visibilitychange', sync);
  sync();
}

type KeyOpts = { fn: () => void; hold?: () => void };
/** Keypad key: fires on pointerdown, optional long-press, pressed state for feedback. */
export function key(node: HTMLElement, opts: KeyOpts) {
  let o = opts, timer = 0, up = 0;
  const down = (e: PointerEvent) => {
    if (e.button > 0) return;
    e.preventDefault();
    node.classList.add('down');
    clearTimeout(up);
    haptic();
    o.fn();
    if (o.hold) timer = window.setTimeout(() => { haptic(25); o.hold!(); }, 500);
  };
  const end = () => { clearTimeout(timer); up = window.setTimeout(() => node.classList.remove('down'), 80); };
  node.addEventListener('pointerdown', down);
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) node.addEventListener(ev, end);
  return { update(n: KeyOpts) { o = n; }, destroy() { clearTimeout(timer); clearTimeout(up); } };
}

type TapOpts = { fn: (e: PointerEvent) => void; long?: (e: PointerEvent) => void };
/**
 * Tap with optional long-press. Both fire on pointerup so focus() and clipboard calls count as
 * a user gesture on iOS. Moving more than 10 px cancels (lets lists scroll).
 */
export function tap(node: HTMLElement, opts: TapOpts) {
  let o = opts, timer = 0, live = false, held = false, sx = 0, sy = 0;
  const reset = () => { clearTimeout(timer); live = false; node.classList.remove('down', 'held'); };
  node.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.stopPropagation();
    // Suppress compatibility mouse events: their mousedown would steal focus from a field we focus on pointerup.
    if (!isField(e.target)) e.preventDefault();
    live = true; held = false; sx = e.clientX; sy = e.clientY;
    node.classList.add('down');
    if (o.long) timer = window.setTimeout(() => { held = true; haptic(20); node.classList.add('held'); }, 480);
  });
  node.addEventListener('pointermove', (e) => { if (live && Math.hypot(e.clientX - sx, e.clientY - sy) > 10) reset(); });
  node.addEventListener('pointerup', (e) => {
    if (!live) return;
    e.stopPropagation();
    const wasHeld = held;
    reset();
    if (wasHeld && o.long) o.long(e); else o.fn(e);
  });
  node.addEventListener('pointercancel', reset);
  node.addEventListener('pointerleave', () => { if (!held) reset(); });
  node.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); o.fn(e as unknown as PointerEvent); } });
  return { update(n: TapOpts) { o = n; }, destroy() { clearTimeout(timer); } };
}

/** Shrinks font-size until the text fits its box (max → min px). */
export function fit(node: HTMLElement, p: { text: string; max: number; min: number }) {
  const run = (q: typeof p) => {
    let f = q.max;
    node.style.fontSize = f + 'px';
    while (node.scrollWidth > node.clientWidth && f > q.min) { f -= 2; node.style.fontSize = f + 'px'; }
  };
  run(p);
  const ro = new ResizeObserver(() => run(p));
  ro.observe(node);
  return { update(q: typeof p) { p = q; run(q); }, destroy() { ro.disconnect(); } };
}

type BackOpts = { del: () => void; clear: () => void };
/**
 * Backspace key: tap deletes one character (on release, so a swipe never deletes first);
 * hold 400 ms clears everything (key shows an "armed" state and a haptic tick);
 * swipe left ≥ 40 px, mostly horizontal, starting on the key clears everything.
 * Moving more than 10 px before the hold threshold cancels the hold. No auto-repeat.
 * Pointer capture keeps the gesture alive when the finger leaves the key.
 */
export function backKey(node: HTMLElement, opts: BackOpts) {
  let o = opts, timer = 0, pid = -1, sx = 0, sy = 0, moved = false, done = false, up = 0;
  const HOLD = 400, SLOP = 10, SWIPE = 40;
  const finish = () => { clearTimeout(timer); pid = -1; up = window.setTimeout(() => node.classList.remove('down', 'armed'), 80); };
  node.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    clearTimeout(up);
    pid = e.pointerId; sx = e.clientX; sy = e.clientY; moved = false; done = false;
    try { node.setPointerCapture(pid); } catch {}
    node.classList.add('down');
    haptic();
    timer = window.setTimeout(() => {
      if (pid < 0 || moved || done) return;
      done = true;
      node.classList.add('armed');
      haptic(25);
      o.clear();
    }, HOLD);
  });
  node.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pid || done) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!moved && Math.hypot(dx, dy) > SLOP) { moved = true; clearTimeout(timer); }
    if (dx <= -SWIPE && Math.abs(dx) >= 2 * Math.abs(dy)) {
      done = true;
      node.classList.add('armed');
      haptic(25);
      o.clear();
    }
  });
  node.addEventListener('pointerup', (e) => {
    if (e.pointerId !== pid) return;
    if (!done && !moved) o.del();
    finish();
  });
  node.addEventListener('pointercancel', (e) => { if (e.pointerId === pid) finish(); });
  return { update(n: BackOpts) { o = n; }, destroy() { clearTimeout(timer); clearTimeout(up); } };
}
