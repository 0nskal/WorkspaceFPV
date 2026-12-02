/**
 * Autotune PID, motion: the screen re-renders by replacing its HTML, so CSS transitions cannot run between states.
 * Instead every render is compared with the one before, and only elements whose state CHANGED get a one-shot class
 * (CSS in autotune-tune.css, 150-250 ms, transform / opacity only, reduced motion respected there):
 * - a new step slides in from the side of the stepper it came from (direction of travel),
 * - a preparation row that just became done, a checkbox just ticked: a short pop of the mark (confirmation),
 * - "ready to fly", "switch found", "all set", the done banner: rise in (cause -> effect),
 * - a newly loaded log: the found list and the result sections come in one after another (reading order).
 * Re-renders that change nothing animate nothing, so telemetry refreshes never replay a motion. A re-render in the
 * middle of a motion (a refresh right after a click) re-applies it with a negative delay, so it continues instead of
 * being cut off or starting over.
 */
export interface MotionSnap {
  step: string;
  stepIndex: number;
  run: unknown;
  marks: Map<string, string>;
  /** Motions still running: element key, class, start time. */
  active: Array<{ key: string; cls: string; t0: number }>;
}

/** Longest one-shot motion [ms] (stagger of up to 5 items included). */
const MAX_MS = 480;

/** States of the marks that can change in place. */
function marks(root: HTMLElement): Map<string, string> {
  const m = new Map<string, string>();
  root.querySelectorAll<HTMLElement>('.tu-row').forEach((el, i) => m.set(`row:${i}`, el.dataset.state ?? ''));
  root.querySelectorAll<HTMLInputElement>('input[data-tick]').forEach((el) => m.set(`tick:${el.dataset.tick}`, el.checked ? '1' : '0'));
  for (const sel of ONCE) m.set(sel, root.querySelector(sel) ? '1' : '0');
  return m;
}
const ONCE = ['.tu-ready[data-ready="1"]', '.ch-found', '.tu-allset', '.tu-done'];

function resolve(root: HTMLElement, key: string): Element | null {
  if (key === 'body') return root.querySelector('.pw-card, .tu-start');
  if (key.startsWith('row:')) return root.querySelectorAll('.tu-row')[Number(key.slice(4))]?.querySelector('.tu-idx') ?? null;
  if (key.startsWith('tick:')) return root.querySelector(`input[data-tick="${key.slice(5)}"] + .tu-box`);
  if (key.startsWith('list:')) {
    const list = root.querySelector(key.slice(5));
    if (list) Array.from(list.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(i)));
    return list;
  }
  return root.querySelector(key);
}

function play(root: HTMLElement, key: string, cls: string, elapsed: number): void {
  const el = resolve(root, key) as HTMLElement | null;
  if (!el) return;
  if (elapsed > 0) {
    el.style.animationDelay = `-${Math.round(elapsed)}ms`;
    if (key.startsWith('list:')) Array.from(el.children).forEach((c, i) => ((c as HTMLElement).style.animationDelay = `${i * 50 - Math.round(elapsed)}ms`));
  }
  el.classList.add(cls);
}

export function motionAfterRender(root: HTMLElement, prev: MotionSnap | null, now: Omit<MotionSnap, 'marks' | 'active'>): MotionSnap {
  const t = performance.now();
  const snap: MotionSnap = { ...now, marks: marks(root), active: [] };
  if (!prev) return snap;
  const start = (key: string, cls: string) => snap.active.push({ key, cls, t0: t });
  if (prev.step !== now.step) start('body', now.stepIndex >= prev.stepIndex ? 'tu-enter-fwd' : 'tu-enter-back');
  else {
    // keep the motions of the same step going across a re-render
    for (const a of prev.active) if (t - a.t0 < MAX_MS) snap.active.push(a);
    if (prev.run !== now.run && now.run) for (const sel of ['.tu-found', '.tu-secs']) start(`list:${sel}`, 'tu-stagger');
    snap.marks.forEach((v, key) => {
      const was = prev.marks.get(key);
      if (was === undefined || was === v) return;
      if (key.startsWith('row:')) {
        if (v === 'done') start(key, 'tu-pop');
      } else if (key.startsWith('tick:')) {
        if (v === '1') start(key, 'tu-pop');
      } else if (v === '1') start(key, 'tu-rise');
    });
  }
  for (const a of snap.active) play(root, a.key, a.cls, t - a.t0);
  return snap;
}
