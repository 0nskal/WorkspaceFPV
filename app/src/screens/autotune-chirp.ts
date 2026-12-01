/**
 * Autotune PID, chirp path: HTML builders for the method choice, the preparation (checks + "assign a switch to CHIRP"),
 * the flight extras and the "put FF / D-Max back" banner. Pure markup like autotune-flow.ts; screens/autotune.ts owns
 * the state, the MSP_RC listening and every write (nothing here talks to the FC).
 */
import { t } from '../i18n';
import { stepToUs, type ModeRange } from '../bf/modes';
import { escapeHtml } from '../ui/dom';
import { icon } from '../ui/icons';
import { planChirpBinding, type AuxChange } from '../wizard/chirp';
import { prepareChecks } from '../wizard/prepare';
import { btn, chip, h2, k, type ViewModel } from './autotune-flow';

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

/* ---------------- method choice (top of step 1) ---------------- */

export function methodView(vm: ViewModel): string {
  const avail = vm.facts.hasChirp;
  const on = vm.method;
  const opt = (id: 'chirp' | 'sticks', disabled: boolean) => `<button type="button" class="ch-opt${on === id ? ' on' : ''}" data-act="method" data-arg="${id}" aria-pressed="${on === id}"${disabled ? ' disabled' : ''}>
      <span class="ch-opt-h"><b>${t(k(`atFlow.chirp.method.${id}.title`))}</b>${id === 'chirp' ? (avail === false ? chip('warn', t('atFlow.chirp.method.missing')) : avail ? chip('ok', t('atFlow.chirp.method.found')) : '') : ''}</span>
      <span class="ch-opt-b">${t(k(`atFlow.chirp.method.${id}.body`))}</span></button>`;
  const note =
    avail === false
      ? `<p class="pw-msg warn">${t('atFlow.chirp.method.noChirp')}</p>`
      : avail === null && !vm.facts.connected
        ? `<p class="pw-hint">${t('atFlow.chirp.method.connect')}</p>`
        : '';
  return `<div class="ch-method"><h3>${t('atFlow.chirp.method.title')}</h3><div class="ch-opts">${opt('chirp', avail === false)}${opt('sticks', false)}</div>${note}</div>`;
}

/* ---------------- step 3: preparation ---------------- */

const range = (r: ModeRange) => `${stepToUs(r.start)}–${stepToUs(r.end)} µs`;

function liveChip(vm: ViewModel): string {
  return `<span class="ch-live" data-ch-chip data-on="${vm.chirp.active ? 1 : 0}"><i></i><span>${t(vm.chirp.active ? 'atFlow.chirp.switch.on' : 'atFlow.chirp.switch.off')}</span></span>`;
}

function track(aux: number, r: { start: number; end: number } | null, us: number | undefined): string {
  const lo = r ? pct(stepToUs(r.start)) : 0;
  const hi = r ? pct(stepToUs(r.end)) : 0;
  return `<div class="ch-track" data-ch-aux="${aux}" aria-hidden="true">${r ? `<span class="ch-fill" style="left:${lo}%;width:${hi - lo}%"></span>` : ''}<span class="ch-mark" data-ch-mark style="left:${pct(us ?? 1500)}%"></span></div>`;
}

/** The "assign a switch to CHIRP" panel. */
export function switchPanel(vm: ViewModel): string {
  const c = vm.chirp;
  const b = c.bind;
  const canAct = vm.facts.connected && !vm.facts.armed;
  const msg = b.msg ? `<p class="pw-msg ${b.msg.kind}" role="status">${escapeHtml(b.msg.text)}</p>` : '';
  let body: string;
  if (!vm.facts.connected) body = `<p class="pw-hint">${t('atFlow.chirp.switch.needFc')}</p>`;
  else if (b.phase === 'listening')
    body = `<p class="pw-lead2 ch-listen" aria-live="polite"><span class="ch-pulse" aria-hidden="true"></span>${t('atFlow.chirp.switch.listen')}</p>
      <p class="pw-hint">${t('atFlow.chirp.switch.listenHint')}</p>
      <div class="pw-btns">${btn('bind-cancel', t('atFlow.chirp.switch.cancel'), 'ghost')}</div>`;
  else if ((b.phase === 'detected' || b.phase === 'saving') && b.det) {
    const plan = planChirpBinding(c.ranges, c.boxId, b.det, vm.facts.armed);
    const rg = plan.ok ? plan.plan.range : null;
    const why = plan.ok ? '' : `<p class="pw-msg err" role="alert">${t(k(`atFlow.chirp.switch.refuse.${plan.reason}`), { aux: b.det.aux + 1 })}</p>`;
    body = `<p class="pw-lead2">${t('atFlow.chirp.switch.found', { aux: b.det.aux + 1, us: Math.round(b.det.toUs) })}</p>
      ${track(b.det.aux, rg, c.rc[4 + b.det.aux])}
      ${rg ? `<p class="pw-hint">${t('atFlow.chirp.switch.preview', { aux: b.det.aux + 1, range: range(rg) })}${plan.ok && plan.plan.replaced ? ` ${t('atFlow.chirp.switch.replaces')}` : ''}</p>` : ''}
      ${why}
      <div class="pw-btns">${btn('bind-save', b.phase === 'saving' ? t('atFlow.chirp.switch.saving') : t('atFlow.chirp.switch.save'), 'light', { icon: 'check', disabled: !plan.ok || !canAct || b.phase === 'saving' })}
        ${btn('bind-start', t('atFlow.chirp.switch.again'), 'ghost', { disabled: !canAct || b.phase === 'saving' })}${btn('bind-cancel', t('atFlow.chirp.switch.cancel'), 'ghost', { disabled: b.phase === 'saving' })}</div>`;
  } else if (c.mine.length) {
    const r = c.mine[0]!;
    body = `<p class="pw-lead2">${t('atFlow.chirp.switch.assigned', { aux: r.aux + 1, range: range(r) })} ${liveChip(vm)}</p>
      ${track(r.aux, r, c.rc[4 + r.aux])}
      <p class="pw-hint">${t('atFlow.chirp.switch.tryIt')}</p>
      <div class="pw-btns">${btn('bind-start', t('atFlow.chirp.switch.change'), 'ghost', { disabled: !canAct })}</div>`;
  } else
    body = `<p class="pw-lead2">${t('atFlow.chirp.switch.none')}</p>
      <p class="pw-hint">${t('atFlow.chirp.switch.noneHint')}</p>
      <div class="pw-btns">${btn('bind-start', t('atFlow.chirp.switch.assign'), 'light', { icon: 'sliders', disabled: !canAct || c.boxId === null, big: true })}</div>`;
  return `<div class="pw-panel ch-switch"><div class="pw-cap mono"><span>${t('atFlow.chirp.switch.title')}</span></div>${body}${msg}</div>`;
}

export interface PrepareParts {
  checkRow: (vm: ViewModel, c: ReturnType<typeof prepareChecks>[number], canFix: boolean) => string;
  erase: string;
}

export function chirpPrepareView(vm: ViewModel, parts: PrepareParts): string {
  const open = vm.checks.filter((c) => c.status === 'fix' && !vm.st.fixed.includes(c.id));
  const nFix = open.reduce((n, c) => n + (c.fix?.length ?? 0), 0);
  const canFix = vm.facts.connected && !vm.facts.armed;
  const status = !vm.facts.connected ? t('atFlow.chirp.prepare.noFc') : nFix ? t('atFlow.chirp.prepare.needs', { n: open.length }) : t('atFlow.chirp.prepare.ready');
  const rest = vm.checks.filter((c) => c.status !== 'manual');
  const manual = vm.checks.filter((c) => c.status === 'manual');
  return `${h2(t('atFlow.chirp.prepare.title'), t('atFlow.chirp.prepare.lead'))}
    <div class="pw-big">
      <div class="pw-big-ico">${icon(nFix ? 'sliders' : 'check', 34)}</div>
      <div class="pw-big-body"><p class="pw-lead2">${status}</p>
        <div class="pw-btns">${btn('fix-all', t('atFlow.chirp.prepare.button'), nFix ? 'light' : 'ghost', { icon: 'arrowUp', disabled: !canFix || !nFix, big: !!nFix })}</div>
        <p class="pw-hint">${t('atFlow.chirp.prepare.restoreNote')}</p>
        ${parts.erase}</div>
    </div>
    <ul class="pw-checks">${rest.map((c) => parts.checkRow(vm, c, canFix)).join('')}</ul>
    ${switchPanel(vm)}
    <div class="pw-cap mono ch-cap">${t('atFlow.basic.prepare.checklist')}</div>
    <ul class="pw-checks">${manual.map((c) => parts.checkRow(vm, c, canFix)).join('')}</ul>`;
}

/* ---------------- step 4: flight extras ---------------- */

/** Safety reminders and the live CHIRP state above the coach card. */
export function flightExtra(vm: ViewModel): string {
  const r = vm.chirp.mine[0];
  return `<div class="ch-safety" role="note"><b>${icon('alert', 16)}${t('atFlow.chirp.flight.safetyTitle')}</b>
      <ul>${['a', 'b', 'c', 'd'].map((x) => `<li>${t(k(`atFlow.chirp.flight.safety.${x}`))}</li>`).join('')}</ul></div>
    ${r ? `<div class="ch-flightlive"><span>${t('atFlow.chirp.flight.watch', { aux: r.aux + 1 })}</span>${liveChip(vm)}</div>` : ''}`;
}

/* ---------------- result: put the test settings back ---------------- */

/** Banner above the result (and the log step): the test settings (FF 0, D-Max off, debug CHIRP) go back to what they were. */
export function restoreBanner(vm: ViewModel): string {
  if (vm.method !== 'chirp') return '';
  if (vm.chirp.restoreCmds.length)
    return `<div class="pw-banner warn ch-restore" role="note">${icon('alert', 16)}<span><b>${t('atFlow.chirp.restore.title')}</b> ${t('atFlow.chirp.restore.body')}</span>
      <span class="pw-banner-btns">${btn('chirp-restore', t('atFlow.chirp.restore.button'), 'light', { disabled: !vm.facts.connected || vm.facts.armed })}</span></div>`;
  if (vm.chirp.restored) return `<div class="pw-banner ch-restore" role="status">${icon('check', 16)}<span>${t('atFlow.chirp.restore.done')}</span></div>`;
  return '';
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

