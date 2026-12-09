/**
 * Autotune PID, chirp path: HTML builders for the method choice, the preparation (checks + "assign a switch to CHIRP"),
 * the flight extras and the "put FF / D-Max back" banner. Pure markup like autotune-flow.ts; screens/autotune.ts owns
 * the state, the MSP_RC listening and every write (nothing here talks to the FC).
 */
import { t } from '../i18n';
import { stepToUs, type ModeRange } from '../bf/modes';
import { escapeHtml } from '../ui/dom';
import { planChirpBinding, type AuxChange } from '../wizard/chirp';
import { btn, k, type ViewModel } from './autotune-flow';

export interface BindUi {
  phase: 'idle' | 'listening' | 'detected' | 'saving';
  /** MSP_RC sample taken when listening started. */
  base: number[] | null;
  det: AuxChange | null;
  msg: { kind: 'ok' | 'err' | 'info'; text: string } | null;
}

/** Everything the chirp views need besides the shared view model (built by screens/autotune.ts). */
export interface ChirpVm {
  /** Permanent id of the CHIRP box (null = this firmware has no CHIRP mode). */
  boxId: number | null;
  ranges: ModeRange[];
  /** Ranges that already switch CHIRP on. */
  mine: ModeRange[];
  bind: BindUi;
  /** Last MSP_RC sample. */
  rc: number[];
  /** The FC reports CHIRP as active right now (MSP_STATUS_EX flags). */
  active: boolean;
  /** `set` lines that put debug_mode, FF and D-Max back to what they were before the wizard (empty = nothing to restore). */
  restoreCmds: string[];
  /** FF / D-Max were put back in this session. */
  restored: boolean;
}

export const emptyBind = (): BindUi => ({ phase: 'idle', base: null, det: null, msg: null });

const US_MIN = 900;
const US_MAX = 2100;
const pct = (us: number) => ((Math.max(US_MIN, Math.min(US_MAX, us)) - US_MIN) / (US_MAX - US_MIN)) * 100;

/* ---------------- step 3: preparation ---------------- */

const range = (r: ModeRange) => `${stepToUs(r.start)}–${stepToUs(r.end)} µs`;

export function liveChip(vm: ViewModel): string {
  return `<span class="ch-live" data-ch-chip data-on="${vm.chirp.active ? 1 : 0}"><i></i><span>${t(vm.chirp.active ? 'atFlow.chirp.switch.on' : 'atFlow.chirp.switch.off')}</span></span>`;
}

function track(aux: number, r: { start: number; end: number } | null, us: number | undefined): string {
  const lo = r ? pct(stepToUs(r.start)) : 0;
  const hi = r ? pct(stepToUs(r.end)) : 0;
  return `<div class="ch-track" data-ch-aux="${aux}" aria-hidden="true">${r ? `<span class="ch-fill" style="left:${lo}%;width:${hi - lo}%"></span>` : ''}<span class="ch-mark" data-ch-mark style="left:${pct(us ?? 1500)}%"></span></div>`;
}

/** The "assign a switch to CHIRP" row body, the tag on its right and whether a switch is assigned. */
export function switchPanel(vm: ViewModel): { body: string; side: string; done: boolean } {
  const c = vm.chirp;
  const b = c.bind;
  const canAct = vm.facts.connected && !vm.facts.armed;
  const msg = b.msg && !(b.msg.kind === 'ok' && c.mine.length && b.phase === 'idle') ? `<p class="pw-msg ${b.msg.kind}" role="status">${escapeHtml(b.msg.text)}</p>` : '';
  let body: string;
  if (!vm.facts.connected) body = `<p class="pw-hint">${t('atFlow.chirp.switch.needFc')}</p>`;
  else if (b.phase === 'listening')
    body = `<p class="tu-line ch-listen" aria-live="polite"><span class="ch-pulse" aria-hidden="true"></span>${t('atFlow.chirp.switch.listen')}</p>
      <p class="pw-hint">${t('atFlow.chirp.switch.listenHint')}</p>
      <div class="pw-btns">${btn('bind-cancel', t('atFlow.chirp.switch.cancel'), 'ghost')}</div>`;
  else if ((b.phase === 'detected' || b.phase === 'saving') && b.det) {
    const plan = planChirpBinding(c.ranges, c.boxId, b.det, vm.facts.armed);
    const rg = plan.ok ? plan.plan.range : null;
    const why = plan.ok ? '' : `<p class="pw-msg err" role="alert">${t(k(`atFlow.chirp.switch.refuse.${plan.reason}`), { aux: b.det.aux + 1 })}</p>`;
    body = `<p class="tu-line ch-found" role="status">${t('atFlow.chirp.switch.found', { aux: b.det.aux + 1, us: Math.round(b.det.toUs) })}</p>
      ${track(b.det.aux, rg, c.rc[4 + b.det.aux])}
      ${rg ? `<p class="pw-hint">${t('atFlow.chirp.switch.preview', { aux: b.det.aux + 1, range: range(rg) })}${plan.ok && plan.plan.replaced ? ` ${t('atFlow.chirp.switch.replaces')}` : ''}</p>` : ''}
      ${why}
      <div class="pw-btns">${btn('bind-save', b.phase === 'saving' ? t('atFlow.chirp.switch.saving') : t('atFlow.chirp.switch.save'), 'light', { icon: 'check', disabled: !plan.ok || !canAct || b.phase === 'saving' })}
        ${btn('bind-start', t('atFlow.chirp.switch.again'), 'ghost', { disabled: !canAct || b.phase === 'saving' })}${btn('bind-cancel', t('atFlow.chirp.switch.cancel'), 'ghost', { disabled: b.phase === 'saving' })}</div>`;
  } else if (c.mine.length) {
    const r = c.mine[0]!;
    body = `<p class="tu-line">${t('atFlow.chirp.switch.assigned', { aux: r.aux + 1, range: range(r) })}</p>
      ${track(r.aux, r, c.rc[4 + r.aux])}
      <p class="pw-hint">${t('atFlow.chirp.switch.tryIt')}</p>
      <div class="pw-btns">${btn('bind-start', t('atFlow.chirp.switch.change'), 'ghost', { disabled: !canAct })}</div>`;
  } else
    body = `<p class="tu-line">${t('atFlow.chirp.switch.none')}</p>
      <p class="pw-hint">${t('atFlow.chirp.switch.noneHint')}</p>
      <div class="pw-btns">${btn('bind-start', t('atFlow.chirp.switch.assign'), 'light', { icon: 'sliders', disabled: !canAct || c.boxId === null })}</div>`;
  const done = c.mine.length > 0 && b.phase === 'idle';
  return { body: body + msg, side: done && vm.facts.connected ? liveChip(vm) : '', done };
}

/* ---------------- live update without re-rendering (10 Hz) ---------------- */

export function updateChirpLive(root: HTMLElement, rc: number[], active: boolean): void {
  root.querySelectorAll<HTMLElement>('.ch-track').forEach((tr) => {
    const us = rc[4 + Number(tr.dataset.chAux)];
    const mark = tr.querySelector<HTMLElement>('[data-ch-mark]');
    if (mark && us !== undefined) mark.style.left = `${pct(us)}%`;
  });
  root.querySelectorAll<HTMLElement>('[data-ch-chip]').forEach((c) => {
    const was = c.dataset.on === '1';
    if (was === active) return;
    c.dataset.on = active ? '1' : '0';
    const s = c.querySelector('span');
    if (s) s.textContent = t(active ? 'atFlow.chirp.switch.on' : 'atFlow.chirp.switch.off');
  });
}

