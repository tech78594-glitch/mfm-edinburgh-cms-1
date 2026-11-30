// An endless, draggable slider (used by the Gallery page's photo strip and social media clips).
// The real slides are copied once before and after, so the strip can loop forever; after every move the
// position is quietly wrapped back into the real set. Drag, swipe, flick, arrow keys and buttons all work.
// Without JavaScript the strip is a plain horizontal scroller.

type Opts = {
  perView: () => number;          // how many slides fill the width
  center?: boolean;                // keep the current slide in the middle (photo strip)
  speed?: number;                  // ms per move
  onChange?: (index: number) => void;
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mod = (a: number, n: number) => ((a % n) + n) % n;
const ease = (t: number) => 1 - Math.pow(1 - t, 4); // like Splide/slick: fast start, soft landing

export function loopSlider(viewport: HTMLElement, track: HTMLElement, opts: Opts) {
  const real = [...track.children] as HTMLElement[];
  const n = real.length;
  if (!n) return null;
  real.forEach((el, i) => { el.dataset.index = String(i); });
  const copy = (el: HTMLElement) => {
    const c = el.cloneNode(true) as HTMLElement;
    // Copies stay clickable (they show at the ends of the loop) but are hidden from screen readers and the Tab key
    c.setAttribute('aria-hidden', 'true');
    c.dataset.copy = '';
    c.querySelectorAll('button, a, video, [tabindex]').forEach((x) => x.setAttribute('tabindex', '-1'));
    c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id'));
    return c;
  };
  real.slice().reverse().forEach((el) => track.prepend(copy(el)));
  real.forEach((el) => track.append(copy(el)));
  const all = [...track.children] as HTMLElement[];
  viewport.classList.add('is-ready');

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let pos = 0, sw = 0, vw = 0, raf = 0, moved = false, current = -1;
  let tween: null | { from: number; to: number; t0: number; dur: number } = null;
  let drag: null | { id: number; x: number; y: number; from: number; lastX: number; lastT: number; v: number; dir: '' | 'x' | 'y' } = null;

  const measure = () => {
    vw = viewport.clientWidth;
    track.style.setProperty('--per', String(opts.perView()));
    sw = all[0].offsetWidth || vw / opts.perView(); // offsetWidth ignores rotation, so tilted cards still line up
    paint();
  };
  const paint = () => {
    const offset = opts.center ? (vw - sw) / 2 : 0;
    track.style.transform = `translate3d(${(-(pos + n) * sw + offset).toFixed(2)}px,0,0)`;
    const idx = mod(Math.round(pos), n);
    if (idx !== current) {
      current = idx;
      all.forEach((el) => el.classList.toggle('is-active', Number(el.dataset.index ?? -1) === idx || all.indexOf(el) % n === idx));
      opts.onChange?.(idx);
    }
  };
  const frame = (t: number) => {
    raf = 0;
    if (tween) {
      const k = tween.dur ? clamp((t - tween.t0) / tween.dur, 0, 1) : 1;
      pos = tween.from + (tween.to - tween.from) * ease(k);
      if (k >= 1) { tween = null; pos = mod(Math.round(pos), n); }
    }
    paint();
    if (tween) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };
  const go = (to: number) => {
    // Wrap first so we never run off the copies
    if (pos > n - 0.5 || pos < -0.5) { const w = mod(pos, n); to += w - pos; pos = w; }
    tween = { from: pos, to, t0: performance.now(), dur: reduced.matches ? 0 : (opts.speed ?? 650) * Math.min(1.6, Math.sqrt(Math.max(1, Math.abs(to - pos)))) };
    kick();
  };
  const target = () => (tween ? tween.to : Math.round(pos));

  viewport.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    tween = null; moved = false;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, from: pos, lastX: e.clientX, lastT: e.timeStamp, v: 0, dir: '' };
  });
  viewport.addEventListener('pointermove', (e) => {
    if (!drag || drag.id !== e.pointerId || !sw) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.dir && Math.hypot(dx, dy) > 6) {
      drag.dir = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      if (drag.dir === 'x') { moved = true; viewport.setPointerCapture(e.pointerId); viewport.classList.add('is-dragging'); }
    }
    if (drag.dir !== 'x') return;
    const dt = Math.max(1, e.timeStamp - drag.lastT);
    drag.v = drag.v * 0.6 + ((-(e.clientX - drag.lastX) / sw) / (dt / 1000)) * 0.4;
    drag.lastX = e.clientX; drag.lastT = e.timeStamp;
    pos = drag.from - dx / sw;
    kick();
  });
  const up = (e: PointerEvent) => {
    if (!drag || drag.id !== e.pointerId) return;
    const d = drag; drag = null;
    viewport.classList.remove('is-dragging');
    if (d.dir === 'x') go(Math.round(pos + clamp(d.v * 0.2, -2, 2)));
    else if (tween === null && pos !== Math.round(pos)) go(Math.round(pos));
  };
  viewport.addEventListener('pointerup', up);
  viewport.addEventListener('pointercancel', up);
  // A drag must not also count as a click on the photo or clip underneath
  viewport.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  viewport.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { go(target() + 1); e.preventDefault(); }
    if (e.key === 'ArrowLeft') { go(target() - 1); e.preventDefault(); }
  });
  // Trackpads: a sideways swipe moves the strip
  let acc = 0, at = 0;
  viewport.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    acc += e.deltaX;
    if (Math.abs(acc) < 40 || e.timeStamp - at < 350) return;
    at = e.timeStamp; go(target() + (acc > 0 ? 1 : -1)); acc = 0;
  }, { passive: false });
  // Keyboard users tabbing onto a slide bring it into view
  real.forEach((el, i) => el.addEventListener('focusin', () => { if (mod(target(), n) !== i) go(target() + (((i - mod(target(), n) + n + Math.floor(n / 2)) % n) - Math.floor(n / 2))); }));

  new ResizeObserver(measure).observe(viewport);
  measure();
  return { next: () => go(target() + 1), prev: () => go(target() - 1), index: () => mod(target(), n), count: n };
}
