/**
 * Autotune PID, motion: the screen re-renders by replacing its HTML, so CSS transitions cannot run between states.
 * Instead every render is compared with the one before, and only elements whose state CHANGED get a one-shot class
 * (CSS in autotune-tune.css, 150-250 ms, transform / opacity only, reduced motion respected there):
 * - a new step slides in from the side of the stepper it came from (direction of travel),
 * - a preparation row that just became done, a checkbox just ticked: a short pop of the mark (confirmation),
 * - "ready to fly", "switch found", "all set", the done banner: rise in (cause -> effect),
 * - a newly loaded log: the found list and the result sections come in one after another (reading order).
 * Re-renders that change nothing animate nothing, so telemetry refreshes never replay a motion.
 */
export interface MotionSnap {
  step: string;
  stepIndex: number;
  run: unknown;
  marks: Map<string, string>;
}

/** States of the marks that can change in place. */
function marks(root: HTMLElement): Map<string, string> {
  const m = new Map<string, string>();
  root.querySelectorAll<HTMLElement>('.tu-row').forEach((el, i) => m.set(`row${i}`, el.dataset.state ?? ''));
  root.querySelectorAll<HTMLInputElement>('input[data-tick]').forEach((el) => m.set(`tick:${el.dataset.tick}`, el.checked ? '1' : '0'));
  const once = ['.tu-ready[data-ready="1"]', '.ch-found', '.tu-allset', '.tu-done'];
  for (const sel of once) m.set(sel, root.querySelector(sel) ? '1' : '0');
  return m;
}

const add = (el: Element | null | undefined, cls: string) => {
  if (!el) return;
  el.classList.remove(cls);
  el.classList.add(cls);
};

export function motionAfterRender(root: HTMLElement, prev: MotionSnap | null, now: Omit<MotionSnap, 'marks'>): MotionSnap {
  const snap: MotionSnap = { ...now, marks: marks(root) };
  if (!prev) return snap;
  const body = root.querySelector('.pw-card, .tu-start');
  if (prev.step !== now.step) {
    add(body, now.stepIndex >= prev.stepIndex ? 'tu-enter-fwd' : 'tu-enter-back');
    return snap;
  }
  if (prev.run !== now.run && now.run) {
    for (const sel of ['.tu-found', '.tu-secs']) {
      const list = root.querySelector(sel);
      if (!list) continue;
      Array.from(list.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--i', String(i)));
      add(list, 'tu-stagger');
    }
  }
  snap.marks.forEach((v, key) => {
    const was = prev.marks.get(key);
    if (was === undefined || was === v) return;
    if (key.startsWith('row') && v === 'done') add(root.querySelectorAll('.tu-row')[Number(key.slice(3))]?.querySelector('.tu-idx'), 'tu-pop');
    else if (key.startsWith('tick:') && v === '1') add(root.querySelector(`input[data-tick="${key.slice(5)}"] + .tu-box`), 'tu-pop');
    else if (!key.startsWith('row') && !key.startsWith('tick:') && v === '1') add(root.querySelector(key), 'tu-rise');
  });
  return snap;
}
