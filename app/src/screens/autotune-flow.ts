/**
 * Autotune PID: the guided flow as pure HTML builders: page frame (header with the "more" menu, four-step stepper,
 * banners), start screen, and the Prepare / Fly / Load log steps. The result step lives in autotune-result.ts (chirp and
 * the shared layout), autotune-basic.ts (stick-move result in Basic) and autotune-expert.ts (analysis workspace).
 * screens/autotune.ts owns state and events.
 */
import type { AutotuneResult } from '../analysis/autotune';
import type { LogQuality } from '../analysis/quality';
import { fmtNum, t, type Key } from '../i18n';
import { escapeHtml } from '../ui/dom';
import { icon, type IconName } from '../ui/icons';
import { intro, tip, type TipKey } from '../ui/tip';
import { CARD, CHIRP_ORDER, flyMinutes, redoPlan, type BlockId } from '../wizard/flight-script';
import type { FlightPart } from '../analysis/tune-flight';
import { prefillFromFc, ruleProfile, STYLES, typicalBuild, PART_KEYS, type FcFacts, type PartKey } from '../wizard/parts';
import type { Check, Method } from '../wizard/prepare';
import type { ChirpVm } from './autotune-chirp';
import { liveChip, switchPanel } from './autotune-chirp';
import { blockFor, canJump, STEPS, stepIndex, type GateInput, type NamedBackup, type StepId, type WizardState } from '../wizard/state';
import type { RoundMetrics } from '../wizard/verdict';
import { fmtBytes } from '../bf/blackbox';

export interface Run {
  res: AutotuneResult;
  /** The synthetic sample flight (never applied to a real FC). */
  sample: boolean;
  name: string;
}

export interface Round {
  n: number;
  at: number;
  name: string;
  metrics: RoundMetrics;
  /** Mean roll step response of the round (for the overlay). */
  curve: number[] | null;
  /** Commands applied after this flight. */
  applied: string[];
}

export type ExpertTab = 'overview' | 'step' | 'noise' | 'filters' | 'propwash' | 'pids' | 'series' | 'chirp' | 'rounds';

export interface UiState {
  tab: ExpertTab;
  stepMode: 'all' | 'size' | 'throttle';
  stepAxis: 'roll' | 'pitch' | 'yaw';
  chirpAxis: 'roll' | 'pitch' | 'yaw';
  signal: 'gyro' | 'gyroUnfilt' | 'dterm';
  form: 'sliders' | 'raw';
  selected: Set<string>;
  hot: boolean;
  /** Open / closed state of the <details> sections (data-details="name"), kept across re-renders. */
  open: Record<string, boolean>;
  session: number | null;
}

export interface ViewModel {
  expert: boolean;
  st: WizardState;
  facts: FcFacts;
  gate: GateInput;
  backups: NamedBackup[];
  backupBusy: boolean;
  backupMsg: { kind: 'ok' | 'err' | 'info'; text: string } | null;
  eraseBusy: boolean;
  checks: Check[];
  run: Run | null;
  busy: { frac: number; label: string } | null;
  error: string | null;
  rounds: Round[];
  ui: UiState;
  aiReady: boolean;
  /** Axes whose PIDs in the log header differ from the FC (empty for the sample flight). */
  mismatch: Array<'roll' | 'pitch' | 'yaw'>;
  /** Test method in effect: chirp only while the firmware has CHIRP, else stick moves. */
  method: Method;
  chirp: ChirpVm;
  /** The loaded log is a CHIRP flight (its result, not the step response, is the main one). */
  chirpLog: boolean;
}

export const k = (s: string) => s as Key;
export const btn = (act: string, label: string, cls = 'ghost', opts: { icon?: IconName; disabled?: boolean; title?: string; arg?: string; big?: boolean } = {}) =>
  `<button type="button" class="btn ${cls}${opts.big ? ' big' : ''}" data-act="${act}"${opts.arg !== undefined ? ` data-arg="${escapeHtml(opts.arg)}"` : ''}${opts.disabled ? ' disabled' : ''}${opts.title ? ` title="${escapeHtml(opts.title)}"` : ''}>${opts.icon ? icon(opts.icon, 16) : ''}${label}</button>`;
export const chip = (kind: 'ok' | 'warn' | 'hot' | 'info' | 'dim', text: string) => `<span class="pw-chip ${kind}">${escapeHtml(text)}</span>`;
export const h2 = (title: string, lead?: string, tipKey?: TipKey) => `<div class="pw-h"><h2 id="pw-h2">${title}${tipKey ? ` ${tip(tipKey)}` : ''}</h2>${lead ? `<p>${lead}</p>` : ''}</div>`;
const stepLabel = (s: StepId) => t(k(`atUx.steps.${s}`));
/** A <details> whose open state survives re-renders (autotune.ts keeps it in ui.open). */
export const fold = (vm: ViewModel, name: string, summary: string, body: string, dflt = false) =>
  `<details class="pw-more" data-details="${name}"${(vm.ui.open[name] ?? dflt) ? ' open' : ''}><summary>${summary}</summary>${body}</details>`;

/* ---------------- frame ---------------- */

export function stepStatus(vm: ViewModel, s: StepId): 'done' | 'now' | 'todo' | 'attention' {
  if (s === vm.st.step) return 'now';
  if (s === 'prepare') {
    const open = vm.checks.some((c) => c.status === 'block' || (c.status === 'fix' && !vm.st.fixed.includes(c.id)));
    if (open && stepIndex(vm.st.reached) >= 1) return 'attention';
    return vm.st.backup && stepIndex(vm.st.reached) >= 1 ? 'done' : 'todo';
  }
  if (s === 'import' && vm.run) return vm.run.res.quality.label === 'poor' && !vm.chirpLog ? 'attention' : 'done';
  if (s === 'propose' && vm.run) return 'done';
  if (blockFor(s, vm.gate)) return 'todo';
  return stepIndex(s) < stepIndex(vm.st.reached) ? 'done' : 'todo';
}

function banner(vm: ViewModel): string {
  if (vm.facts.armed) return `<div class="pw-banner hot" role="alert">${icon('alert', 16)}<span>${t('atFlow.armedBanner')}</span></div>`;
  if (!vm.facts.connected && vm.st.step !== 'propose' && vm.st.step !== 'import')
    return `<div class="pw-banner">${icon('plug', 16)}<span>${t(vm.expert ? 'atFlow.notConnected' : 'atFlow.basic.notConnected')}</span><span class="pw-banner-btns">${btn('connect', t('atFlow.connect'), 'light')}${btn('demo', t('atFlow.demo'))}</span></div>`;
  return '';
}

function stepper(vm: ViewModel): string {
  return `<ol class="pw-steps compact" aria-label="${escapeHtml(t('atFlow.stepper.aria'))}">${STEPS.map((s, n) => {
    const status = stepStatus(vm, s);
    const can = canJump(vm.st, s, vm.gate, vm.expert) || (s === 'propose' && !!vm.run);
    return `<li class="${status}"><button type="button" data-act="goto" data-arg="${s}" ${can ? '' : 'disabled'} ${s === vm.st.step ? 'aria-current="step"' : ''}>
        <span class="pw-num">${status === 'done' ? icon('check', 14) : status === 'attention' ? '!' : n + 1}</span>
        <span class="pw-st"><b>${stepLabel(s)}</b><small>${t(k(`atFlow.status.${status}`))}</small></span></button></li>`;
  }).join('')}</ol>`;
}

/** The "more" menu: the sample log and the reset are not equal buttons next to the main action. */
function moreMenu(vm: ViewModel): string {
  const item = (act: string, label: string, ic: IconName) => `<button type="button" class="pw-menu-i" data-act="${act}">${icon(ic, 15)}${label}</button>`;
  return `<details class="pw-menu" data-menu><summary class="btn ghost" aria-label="${escapeHtml(t('atUx.menu.more'))}">${icon('more', 16)}<span>${t('atUx.menu.more')}</span></summary>
    <div class="pw-menu-list" role="menu">${item('sample', t('atUx.menu.sample'), 'play')}${item('pick', t('atUx.menu.open'), 'download')}${vm.st.started ? item('home', t('atUx.menu.start'), 'arrowRight') : ''}${item('reset', t('atUx.menu.reset'), 'trash')}</div></details>`;
}

/** Page frame: header, then (once started) stepper, banners and the step body, then the back / next row. */
export function shell(vm: ViewModel, body: string, o: { bare?: boolean } = {}): string {
  const head = `<header class="pw-head"><div><h1>${t('atFlow.title')}</h1></div><div class="pw-head-r">${moreMenu(vm)}</div></header>`;
  const file = '<input type="file" accept=".csv,.txt,.bbl,.bfl,.log,text/csv" hidden data-file>';
  if (!vm.st.started) return `${vm.expert ? '' : intro('tips.autotune.intro')}${head}${banner(vm)}${body}${file}`;
  const i = stepIndex(vm.st.step);
  const next = STEPS[i + 1];
  const block = next ? blockFor(next, vm.gate) : null;
  const foot = `<footer class="pw-foot">
      ${i > 0 ? btn('prev', t('atFlow.back'), 'ghost') : '<span></span>'}
      <span class="pw-foot-r">${block ? `<span class="pw-why">${t(k(`atFlow.block.${block}`))}</span>` : ''}
      ${next && vm.st.step !== 'flight' ? btn('next', `${t('atFlow.next')} ${icon('arrowRight', 16)}`, 'light', { disabled: !!block }) : ''}</span>
    </footer>`;
  return `${head}${stepper(vm)}${banner(vm)}${o.bare ? body : `<section class="pw-card" aria-labelledby="pw-h2">${body}</section>`}${foot}${file}`;
}

/* ---------------- start screen ---------------- */

export { flyMinutes };

/** A status row: label, value, and a small state dot (ok / warn / dim) instead of a chip. */
const statusRow = (label: string, value: string, state: 'ok' | 'warn' | 'dim') => `<div class="tu-st" data-s="${state}"><dt>${label}</dt><dd><i aria-hidden="true"></i>${value}</dd></div>`;

export function startView(vm: ViewModel): string {
  const f = vm.facts;
  const chirp = vm.method === 'chirp';
  const mine = vm.chirp.mine[0];
  const rows = [
    statusRow(t('atUx.start.fc'), t(f.connected ? (f.demo ? 'atUx.start.fcDemo' : 'atUx.start.fcOn') : 'atUx.start.fcOff'), f.connected ? 'ok' : 'warn'),
    f.firmware ? statusRow(t('atUx.start.firmware'), `<span class="mono">${escapeHtml(f.firmware)}</span>`, 'dim') : '',
    statusRow(t('atUx.start.chirp'), t(f.hasChirp === true ? 'atUx.start.chirpYes' : f.hasChirp === false ? 'atUx.start.chirpNo' : 'atUx.start.chirpUnknown'), f.hasChirp === true ? 'ok' : f.hasChirp === false ? 'warn' : 'dim'),
    chirp ? statusRow(t('atUx.start.sw'), mine ? t('atUx.start.swYes', { aux: mine.aux + 1 }) : t(f.connected ? 'atUx.start.swNo' : 'atUx.start.swUnknown'), mine ? 'ok' : 'dim') : '',
    statusRow(t('atUx.start.last'), vm.run ? `<span class="mono">${escapeHtml(vm.run.name)}</span> ${btn('goto', t('atUx.start.lastShow'), 'linkish', { arg: 'propose' })}` : t('atUx.start.lastNone'), vm.run ? 'ok' : 'dim'),
  ].join('');
  const what = (id: 'pid' | 'filters' | 'propwash', text: string) => `<li><b>${t(k(`atUx.start.what.${id}`))}</b><span>${text}</span></li>`;
  const inProgress = !!(vm.st.backup || vm.run || stepIndex(vm.st.reached) > 0);
  const fly = flyMinutes(vm.method);
  const main = inProgress ? btn('resume', t('atUx.start.resume'), 'light', { icon: 'arrowRight', big: true }) : btn('start', t(chirp ? 'atUx.start.go' : 'atUx.start.goSticks'), 'light', { icon: 'play', big: true });
  const alt = f.hasChirp !== false ? btn('method', t(chirp ? 'atUx.start.sticks' : 'atUx.start.chirpBack'), 'linkish', { arg: chirp ? 'sticks' : 'chirp' }) : '';
  return `<section class="pw-card tu-start" aria-label="${escapeHtml(t('atFlow.title'))}">
      <p class="tu-lead">${t('atUx.start.lead')}</p>
      <ol class="tu-what">${what('pid', t(chirp ? 'atUx.start.what.pidText' : 'atUx.start.what.sticksText'))}${what('filters', t('atUx.start.what.filtersText'))}${what('propwash', t('atUx.start.what.propwashText'))}</ol>
      <dl class="tu-status" aria-label="${escapeHtml(t('atUx.start.status'))}">${rows}</dl>
      ${f.hasChirp === false ? `<p class="pw-msg warn">${t('atUx.start.noChirp')}</p>` : ''}
      <div class="tu-actions">${main}${btn('have-log', t('atUx.start.haveLog'), 'ghost')}${alt}</div>
      <p class="pw-hint">${t('atUx.start.time', { total: fly + 7, fly })}</p>
    </section>`;
}

/* ---------------- 1 prepare ---------------- */

function factRows(f: FcFacts): string {
  const rows: Array<[string, string]> = [];
  const add = (key: string, v: string | null) => {
    if (v !== null && v !== '') rows.push([t(k(`atFlow.parts.fact.${key}`)), v]);
  };
  add('firmware', f.firmware);
  add('board', f.board);
  add('protocol', f.protocol);
  add('bidir', f.bidir === null ? null : f.bidir ? t('common.on') : t('common.off'));
  add('rpm', f.rpmHarmonics === null ? null : f.rpmHarmonics ? t('atFlow.parts.fact.rpmVal', { n: f.rpmHarmonics }) : t('common.off'));
  add('loop', f.pidLoopHz ? `${fmtNum(f.pidLoopHz / 1000, 1)} kHz` : null);
  const dev = f.bbDevice === null ? null : (['none', 'flash', 'sd', 'serial'][f.bbDevice] ?? 'none');
  add('blackbox', dev ? t('atFlow.parts.fact.bbVal', { dev: t(k(`atFlow.parts.dev.${dev}`)), hz: f.bbRateHz ? Math.round(f.bbRateHz) : '?' }) : null);
  add('debug', f.debugName ?? (f.debugIndex !== null ? `#${f.debugIndex}` : null));
  add('battery', f.cells ? t('atFlow.parts.fact.batteryVal', { cells: f.cells, v: f.vbat !== null ? fmtNum(f.vbat, 1) : '?' }) : null);
  add('motors', f.motorCount ? t('atFlow.parts.fact.motorsVal', { n: f.motorCount, poles: f.motorPoles ?? '?' }) : null);
  add('pid', f.pid ? `${f.pid.roll.join('/')} · ${f.pid.pitch.join('/')} · ${f.pid.yaw.join('/')}` : null);
  add('filters', f.gyroLpf1Hz !== null ? `${f.gyroLpf1Hz} / ${f.dtermLpf1Hz ?? '?'} Hz` : null);
  add('elrs', f.elrs);
  if (!rows.length) return `<p class="pw-empty">${t('atFlow.parts.noFacts')}</p>`;
  return `<dl class="pw-facts">${rows.map(([l, v]) => `<div><dt>${escapeHtml(l)}</dt><dd class="mono">${escapeHtml(v)}</dd></div>`).join('')}</dl>`;
}

function field(vm: ViewModel, key: PartKey): string {
  const p = vm.st.parts;
  const v = p[key];
  const pre = prefillFromFc(vm.facts);
  const empty = v === null || v === '';
  const state = !empty && pre[key] !== undefined && pre[key] === v ? 'detected' : empty ? 'ask' : 'typed';
  const label = t(k(`atFlow.parts.f.${key}`));
  const id = `pw-f-${key}`;
  const unit: Partial<Record<PartKey, string>> = { frameIn: t('atFlow.parts.unit.in'), propIn: t('atFlow.parts.unit.in'), capacityMah: t('atFlow.parts.unit.mah'), weightG: t('atFlow.parts.unit.g'), vtxMw: t('atFlow.parts.unit.mw'), motorKv: t('atFlow.parts.unit.kv') };
  let input: string;
  const val = empty ? '' : escapeHtml(String(v));
  const opts = (vals: Array<string | number>, fmt: (x: string | number) => string) => `<option value="">${t('atFlow.parts.ph.choose')}</option>${vals.map((c) => `<option value="${c}" ${v === c ? 'selected' : ''}>${fmt(c)}</option>`).join('')}`;
  if (key === 'style') input = `<select id="${id}" data-part="style">${opts(STYLES, (s) => t(k(`atFlow.parts.style.${s}`)))}</select>`;
  else if (key === 'cells') input = `<select id="${id}" data-part="cells">${opts([1, 2, 3, 4, 5, 6, 7, 8], (c) => `${c}S`)}</select>`;
  else if (key === 'propBlades') input = `<select id="${id}" data-part="propBlades">${opts([2, 3, 4, 5, 6], String)}</select>`;
  else if (key === 'motorStator' || key === 'escProtocol') input = `<input id="${id}" type="text" data-part="${key}" value="${val}" maxlength="24" ${key === 'motorStator' ? `placeholder="${t('atFlow.parts.ph.stator')}"` : ''} autocomplete="off">`;
  else input = `<input id="${id}" type="number" inputmode="decimal" min="0" step="any" data-part="${key}" value="${val}">`;
  return `<div class="pw-field ${state}"><label for="${id}">${label}${chip(state === 'detected' ? 'ok' : state === 'ask' ? 'warn' : 'dim', t(k(`atFlow.chip.${state}`)))}</label>
    <div class="pw-in">${input}${unit[key] ? `<em>${unit[key]}</em>` : ''}</div></div>`;
}

export const FRAME_SIZES = [2, 3, 3.5, 4, 5, 6, 7];

function basicParts(vm: ViewModel): string {
  const p = vm.st.parts;
  const f = vm.facts;
  const det: string[] = [];
  if (f.firmware) det.push(f.firmware);
  if (f.cells) det.push(`${f.cells}S`);
  if (f.protocol) det.push(f.bidir ? `${f.protocol} + RPM` : f.protocol);
  if (f.motorCount) det.push(t('atFlow.parts.fact.motorsVal', { n: f.motorCount, poles: f.motorPoles ?? '?' }));
  const typ = typicalBuild(p.frameIn);
  const sizeBtn = (s: number) => `<button type="button" class="pw-pick${p.frameIn === s ? ' on' : ''}" data-act="frame" data-arg="${s}" aria-pressed="${p.frameIn === s}">${fmtNum(s, s % 1 ? 1 : 0)}"</button>`;
  const styleBtn = (s: (typeof STYLES)[number]) => `<button type="button" class="pw-pick wide${p.style === s ? ' on' : ''}" data-act="style" data-arg="${s}" aria-pressed="${p.style === s}">${t(k(`atFlow.parts.style.${s}`))}</button>`;
  return `${det.length ? `<div class="pw-detected">${icon('check', 16)}<span>${t('atFlow.basic.drone.detected')}</span>${det.map((d) => chip('ok', d)).join('')}</div>` : ''}
    <div class="pw-q2"><h3>${t('atFlow.basic.drone.frameQ')}</h3><div class="pw-picks">${FRAME_SIZES.map(sizeBtn).join('')}</div>
      ${typ ? `<p class="pw-hint">${t('atFlow.basic.drone.typical', { size: fmtNum(p.frameIn ?? 0, p.frameIn && p.frameIn % 1 ? 1 : 0), prop: fmtNum(typ.prop, typ.prop % 1 ? 1 : 0), stator: typ.stator })}</p>` : `<p class="pw-hint">${t('atFlow.basic.drone.frameHint')}</p>`}</div>
    <div class="pw-q2"><h3>${t('atFlow.basic.drone.styleQ')}</h3><div class="pw-picks">${STYLES.map(styleBtn).join('')}</div></div>`;
}

/** The drone form: Basic asks two questions, Expert shows every field next to what the FC reported. */
function droneForm(vm: ViewModel): string {
  if (!vm.expert) return basicParts(vm);
  const p = vm.st.parts;
  const typ = typicalBuild(p.frameIn);
  const notes = ruleProfile(p, vm.facts);
  const aiBtn = btn('ai-parts', t('atFlow.parts.askAi'), 'light', { icon: 'chip', disabled: !vm.facts.connected || !vm.aiReady });
  const aiHint = !vm.aiReady ? `<p class="pw-hint">${t('atFlow.parts.aiNotReady')}</p>` : !vm.facts.connected ? `<p class="pw-hint">${t('atFlow.parts.aiNeedsFc')}</p>` : '';
  return `<div class="pw-grid2">
      <div class="pw-panel"><div class="pw-cap mono">${t('atFlow.parts.fromFc')}</div>${factRows(vm.facts)}</div>
      <div class="pw-panel"><div class="pw-cap mono">${t('atFlow.parts.yourBuild')}</div>
        <div class="pw-form">${PART_KEYS.map((key) => field(vm, key)).join('')}</div>
        ${typ ? `<div class="pw-typ"><span>${t('atFlow.parts.typical', { size: fmtNum(p.frameIn ?? 0, p.frameIn && p.frameIn % 1 ? 1 : 0), stator: typ.stator, kv1: typ.kv[0], kv2: typ.kv[1], cells: typ.kvCells, prop: fmtNum(typ.prop, typ.prop % 1 ? 1 : 0), blades: typ.blades })}</span>${btn('typical', t('atFlow.parts.useTypical'), 'ghost')}</div>` : ''}
      </div>
    </div>
    <div class="pw-panel"><div class="pw-cap mono">${t('atFlow.parts.profile')}</div>
      <ul class="pw-notes">${notes.map((n) => `<li class="${n.level}"><i></i>${escapeHtml(t(k(`atFlow.parts.rule.${n.code}`), n.params))}</li>`).join('')}</ul>
      <div class="pw-btns">${aiBtn}</div>${aiHint}
    </div>`;
}

export function checkRow(vm: ViewModel, c: Check, canFix: boolean): string {
  const base = `atFlow.prepare.c.${c.id}`;
  const applied = c.status === 'fix' && vm.st.fixed.includes(c.id);
  const kind = c.status === 'ok' ? 'ok' : c.status === 'block' ? 'hot' : c.status === 'fix' ? (applied ? 'ok' : 'warn') : c.status === 'warn' ? 'warn' : 'info';
  const textKey = `${base}.${c.status === 'block' ? 'block' : c.status}`;
  let right = '';
  if (c.status === 'fix') right = applied ? chip('ok', t('atFlow.prepare.applied')) : btn('fix', t('atFlow.prepare.fix'), 'ghost', { arg: c.id, disabled: !canFix });
  const cmds = c.fix && !applied && vm.expert ? `<code class="mono">${escapeHtml(c.fix.join('  ·  '))}</code>` : '';
  return `<li class="pw-check ${kind}"><i class="pw-dot"></i><div><b>${t(k(`${base}.title`))}</b><p>${escapeHtml(t(k(textKey), c.params))}</p>${cmds}</div><div class="pw-check-r">${right}</div></li>`;
}

/** "Clear old logs" block (offered when the flash holds something). */
export function eraseHtml(vm: ViewModel): string {
  const canFix = vm.facts.connected && !vm.facts.armed;
  const flash = vm.checks.find((c) => c.id === 'flash');
  const flashFull = flash?.status === 'warn';
  return vm.facts.flash?.supported && (vm.facts.flash.used ?? 0) > 0
    ? `<div class="pw-erase"><p>${t(flashFull ? 'atFlow.basic.prepare.eraseLead' : 'atFlow.basic.prepare.eraseOpt', { pct: flash?.params?.['pct'] ?? '?' })}</p>${btn('erase', vm.eraseBusy ? t('atFlow.basic.prepare.erasing') : t('atFlow.basic.prepare.erase'), flashFull ? 'light' : 'ghost', { icon: 'trash', disabled: !canFix || vm.eraseBusy })}</div>`
    : '';
}

export function qualityBlock(q: LogQuality): string {
  const kind = q.label === 'good' ? 'ok' : q.label === 'ok' ? 'warn' : 'hot';
  return `<div class="pw-q">
      <div class="pw-q-score ${kind}"><span class="mono">${t('atFlow.import.quality')} ${tip('tips.autotune.quality')}</span><b>${q.score}</b>${chip(kind, t(k(`atFlow.import.label.${q.label}`)))}</div>
      <div class="pw-q-parts">${q.parts
        .map((p) => `<div class="pw-q-row"><span>${t(k(`atFlow.import.part.${p.id}`))}</span><span class="pw-q-bar ${p.value === null ? 'na' : ''}"><i style="width:${Math.round((p.value ?? 0) * 100)}%"></i></span><span class="mono">${p.value === null ? t('atFlow.import.noData') : `${Math.round(p.value * 100)}%`}</span></div>`)
        .join('')}</div>
      <ul class="pw-notes">${q.advice.length ? q.advice.map((a) => `<li class="${a === 'noThrottle' || a === 'rcFallback' ? 'info' : 'warn'}"><i></i>${t(k(`atFlow.import.advice.${a}`))}</li>`).join('') : `<li class="ok"><i></i>${t('atFlow.import.allGood')}</li>`}</ul>
    </div>`;
}

export function busyBlock(b: { frac: number; label: string }): string {
  return `<div class="pw-drop"><h3>${escapeHtml(b.label)}</h3><div class="at-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(b.frac * 100)}"><i style="width:${Math.round(b.frac * 100)}%"></i></div><p class="pw-hint">${t('at.busyNote')}</p></div>`;
}

/** Drop zone with the two ways in: read from the drone (flash) or open a file. */
export function dropBlock(vm: ViewModel, o: { lead?: boolean } = {}): string {
  const f = vm.facts;
  const used = f.flash?.used ?? 0;
  const why = !f.connected ? t('atUx.load.needFc') : f.armed ? t('atUx.load.armed') : f.flash && !f.flash.supported ? t('atUx.load.noFlash') : f.flash && used === 0 ? t('atUx.load.empty') : '';
  const can = f.connected && !f.armed && !!f.flash?.supported && used > 0;
  const hint = f.connected && f.flash?.supported && used > 0 ? `<p class="pw-hint">${t('atUx.load.size', { size: fmtBytes(used) })}</p>` : '';
  return `<div class="pw-drop" data-drop>
      ${o.lead === false ? '' : `<p>${t(f.connected ? 'atUx.load.leadFc' : 'atUx.load.leadFile')}</p>`}
      <div class="pw-btns">${btn('fc-log', t('atUx.load.fromFc'), 'light', { icon: 'download', disabled: !can, big: true })}${btn('pick', t('atUx.load.fromFile'), 'ghost')}${f.demo ? btn('sample', t('atUx.menu.sample'), 'ghost', { icon: 'play' }) : ''}</div>
      ${can ? hint : why ? `<p class="pw-hint">${why}</p>` : ''}
      <p class="pw-hint">${t(vm.expert ? 'at.how' : 'atFlow.basic.import.where')}</p>
      ${vm.error ? `<p class="pw-msg err" role="alert">${escapeHtml(vm.error)}</p>` : ''}
    </div>`;
}



type RowState = 'done' | 'todo' | 'wait';

/** One numbered row of the preparation list: state mark, title, body (no card inside the card). */
const prepRow = (n: number, state: RowState, title: string, body: string, side = '') =>
  `<li class="tu-row" data-state="${state}"><span class="tu-idx" aria-hidden="true">${state === 'done' ? icon('check', 14) : n}</span>
    <div class="tu-row-b"><div class="tu-row-h"><h3>${title}</h3>${side}</div>${body}</div></li>`;

/** Safety copy: made by the app when the drone is connected; one line with a preview. */
function backupRow(vm: ViewModel, n: number): string {
  const connected = vm.facts.connected;
  let body: string;
  let state: RowState = 'todo';
  if (vm.backupBusy) body = `<p class="tu-line">${t('atUx.prep.backup.making')}</p>`;
  else if (vm.st.backup) {
    state = 'done';
    const b = vm.backups.find((x) => x.name === vm.st.backup);
    const lines = b ? b.text.split(/\r?\n/) : [];
    const shown = lines.slice(0, 400).join('\n') + (lines.length > 400 ? '\n...' : '');
    body = `<p class="tu-line">${t('atUx.prep.backup.done')} <span class="mono">${escapeHtml(vm.st.backup)}</span></p>
      ${b ? fold(vm, 'backup', t('atUx.prep.backup.preview'), `<pre class="at-cmd mono pw-pre">${escapeHtml(shown)}</pre><div class="pw-btns">${btn('dl-backup', t('atUx.prep.backup.download'), 'ghost', { arg: b.name, icon: 'download' })}</div>`) : ''}`;
  } else if (!connected) {
    state = 'wait';
    body = `<p class="tu-line dim">${t('atUx.prep.backup.wait')}</p>`;
  } else body = `<p class="pw-msg err" role="status">${t('atUx.prep.backup.failed')}</p><div class="pw-btns">${btn('backup', t('atUx.prep.backup.retry'), 'light', { disabled: vm.facts.armed })}</div>`;
  const msg = vm.backupMsg && vm.backupMsg.kind !== 'ok' && !vm.backupBusy && !vm.st.backup ? `<p class="pw-msg ${vm.backupMsg.kind}">${escapeHtml(vm.backupMsg.text)}</p>` : '';
  return prepRow(n, state, t('atUx.prep.backup.title'), body + msg);
}

function testRow(vm: ViewModel, n: number): string {
  const chirp = vm.method === 'chirp';
  const open = vm.checks.filter((c) => c.status === 'fix' && !vm.st.fixed.includes(c.id));
  const nFix = open.reduce((m, c) => m + (c.fix?.length ?? 0), 0);
  const canFix = vm.facts.connected && !vm.facts.armed;
  const pre = chirp ? 'atFlow.chirp.prepare' : 'atFlow.basic.prepare';
  const list = vm.checks.filter((c) => c.status !== 'manual');
  const state: RowState = !vm.facts.connected ? 'wait' : nFix ? 'todo' : 'done';
  const side = vm.facts.connected ? `<span class="tu-tag" data-s="${nFix ? 'warn' : 'ok'}">${nFix ? t('atUx.prep.test.todo', { n: open.length }) : t('atUx.prep.test.ready')}</span>` : '';
  const body = `<p class="tu-line${vm.facts.connected ? '' : ' dim'}">${!vm.facts.connected ? t(`${pre}.noFc`) : nFix ? t(`${pre}.needs`, { n: open.length }) : t(`${pre}.ready`)}</p>
    ${nFix ? `<div class="pw-btns">${btn('fix-all', t(`${pre}.button`), 'light', { icon: 'arrowUp', disabled: !canFix })}</div>` : ''}
    ${chirp ? `<p class="pw-hint">${t('atFlow.chirp.prepare.restoreNote')}</p>` : ''}${eraseHtml(vm)}
    ${fold(vm, 'checks', t('atUx.prep.test.details', { n: list.length }), `<ul class="pw-checks">${list.map((c) => checkRow(vm, c, canFix)).join('')}</ul>`)}`;
  return prepRow(n, state, t('atUx.prep.test.title'), body, side);
}

export function prepareView(vm: ViewModel): string {
  const chirp = vm.method === 'chirp';
  const alt = vm.facts.hasChirp !== false ? `<p class="pw-hint">${t('atUx.prep.methodNote')}: ${btn('method', t(chirp ? 'atUx.start.sticks' : 'atUx.start.chirpBack'), 'linkish', { arg: chirp ? 'sticks' : 'chirp' })}</p>` : '';
  const sw = chirp ? switchPanel(vm) : null;
  const rows = [backupRow(vm, 1), testRow(vm, 2), sw ? prepRow(3, sw.done ? 'done' : vm.facts.connected ? 'todo' : 'wait', t('atUx.prep.sw.title'), sw.body, sw.side) : ''].join('');
  const allSet = !!vm.st.backup && !vm.gate.needSwitch && !vm.checks.some((c) => c.status === 'fix' && !vm.st.fixed.includes(c.id)) && vm.facts.connected;
  return `${h2(t('atUx.prep.title'), t('atUx.prep.lead'), vm.expert ? 'tips.autotune.prepare' : 'tips.autotune.bPrepare')}
    <ol class="tu-rows">${rows}</ol>
    ${allSet ? `<p class="tu-allset" role="status">${icon('check', 16)}<span>${t('atUx.prep.allSet')}</span></p>` : ''}
    <div class="tu-drone">${fold(vm, 'drone', t('atUx.prep.drone.summary'), `<p class="pw-hint">${t('atUx.prep.drone.hint')}</p>${droneForm(vm)}`, vm.method === 'sticks' && !vm.st.parts.frameIn)}</div>
    ${alt}`;
}

/* ---------------- 2 flight card ---------------- */

const AXIS_LABEL: Record<string, string> = { roll: 'Roll', pitch: 'Pitch', yaw: 'Yaw' };
const partLabel = (p: FlightPart) => t(k(`atUx.load.part.${p}`));

function blockBody(id: BlockId): string {
  const b = `atUx.fly.block.${id}`;
  if (id === 'throttle')
    return `<ul class="tu-moves"><li>${t('atUx.fly.block.throttle.punch')}</li><li>${t('atUx.fly.block.throttle.chop')}</li></ul><p class="tu-why">${t('atUx.fly.block.throttle.why')}</p>`;
  if (id === 'chirp')
    return `<p>${t('atUx.fly.block.chirp.body')}</p>
      <p class="tu-sub">${t('atUx.fly.block.chirp.order')}</p>
      <ol class="tu-axes">${CHIRP_ORDER.map((a, i) => `<li><span class="mono">${i + 1}</span>${AXIS_LABEL[a]}</li>`).join('')}</ol>
      <p class="tu-why">${t('atUx.fly.block.chirp.reset')}</p>`;
  return `<p>${t(k(`${b}.body`))}</p>`;
}

function tickRow(id: keyof WizardState['ticks'], vm: ViewModel): string {
  return `<li><label class="tu-tick"><input type="checkbox" data-tick="${id}" ${vm.st.ticks[id] ? 'checked' : ''}><span class="tu-box" aria-hidden="true">${icon('check', 13)}</span><span>${t(k(`atUx.fly.check.${id}`))}</span></label></li>`;
}

export function flightView(vm: ViewModel): string {
  const chirp = vm.method === 'chirp';
  const blocks = CARD[vm.method];
  const ids = (chirp ? ['battery', 'space', 'switchOff', 'disarm'] : ['battery', 'space']) as Array<keyof WizardState['ticks']>;
  const done = ids.filter((i) => vm.st.ticks[i]).length;
  const ready = done === ids.length;
  const missing = vm.run?.res.segments?.missing ?? [];
  const redo = missing.length ? redoPlan(missing) : null;
  const redoHtml = redo
    ? `<p class="pw-msg info">${t('atUx.fly.redo', { parts: redo.parts.map(partLabel).join(', ') })}${redo.yawOnly && chirp ? ` ${t('atUx.fly.redoAxis')}` : ''}</p>`
    : '';
  const card = `<ol class="tu-card">${blocks
    .map((id, i) => {
      const meta = id === 'land' ? '' : `<span class="tu-meta mono">${t(k(`atUx.fly.block.${id}.meta`))}</span>`;
      return `<li class="tu-block" data-block="${id}"><span class="tu-letter mono" aria-hidden="true">${'ABCD'[i]}</span><div class="tu-block-b"><div class="tu-block-h"><h3>${t(k(`atUx.fly.block.${id}.title`))}</h3>${meta}</div>${blockBody(id)}</div></li>`;
    })
    .join('')}</ol>`;
  const watch = chirp && vm.chirp.mine[0] && vm.facts.connected ? `<div class="tu-watch"><span>${t('atUx.fly.watch', { aux: vm.chirp.mine[0].aux + 1 })}</span>${liveChip(vm)}<span class="tu-watch-warn">${t('atUx.fly.switchOn')}</span></div>` : '';
  const pre = `<aside class="tu-pre" aria-labelledby="tu-pre-h">
      <h3 id="tu-pre-h">${t('atUx.fly.check.title')}</h3>
      <ul class="tu-ticks">${ids.map((i) => tickRow(i, vm)).join('')}</ul>
      <p class="tu-ready" data-ready="${ready ? 1 : 0}" role="status">${ready ? `${icon('check', 15)}<span>${t('atUx.fly.check.ready')}</span>` : `<span>${t('atUx.fly.check.todo', { n: done, total: ids.length })}</span>`}</p>
      ${watch}
      <div class="tu-pre-btns">${btn('goto', `${t('atUx.fly.toLog')} ${icon('arrowRight', 16)}`, ready ? 'light' : 'ghost', { arg: 'import' })}${btn('print', t('atUx.fly.print'), 'linkish')}</div>
    </aside>`;
  return `${h2(t('atUx.fly.title'), `${t('atUx.fly.lead')} <span class="tu-total">${t('atUx.fly.total', { min: flyMinutes(vm.method) })}</span>`, vm.expert ? 'tips.autotune.flight' : 'tips.autotune.bFly')}
    ${redoHtml}
    <div class="tu-fly">${card}${pre}</div>`;
}

/* ---------------- 3 load log ---------------- */

export function importView(vm: ViewModel): string {
  const title = h2(t('atUx.load.title'), undefined, vm.expert ? 'tips.autotune.drop' : 'tips.autotune.bLoad');
  if (vm.busy) return title + busyBlock(vm.busy);
  if (!vm.run) return title + dropBlock(vm);
  const r = vm.run.res;
  const a = r.analysis;
  const dur = `${Math.floor(a.duration / 60)}:${String(Math.round(a.duration % 60)).padStart(2, '0')} ${t('at.unit.min')}`;
  const file = `<div class="tu-file"><span class="mono">${escapeHtml(t('atFlow.import.summary', { name: vm.run.name, dur, khz: fmtNum(a.fs / 1000, 1) }))}</span>${btn('pick', t('atUx.load.another'), 'linkish')}</div>`;
  const seg = r.segments;
  const chirp = vm.method === 'chirp' || vm.chirpLog;
  const parts: FlightPart[] = chirp ? ['punches', 'chops', 'roll', 'pitch', 'yaw'] : ['punches', 'chops'];
  const total = Math.max(1, seg.duration);
  const pct = (v: number) => `${Math.max(0, Math.min(100, (v / total) * 100)).toFixed(2)}%`;
  const tl = `<div class="tu-tl" role="img" aria-label="${escapeHtml(t('atUx.load.timeline'))}">${seg.timeline.map((x) => `<span class="tu-seg" data-k="${x.kind}" style="left:${pct(x.t0)};width:${pct(Math.max(0.3, x.t1 - x.t0))}"></span>`).join('')}</div>`;
  const value = (p: FlightPart): { ok: boolean; text: string } => {
    if (p === 'punches') return { ok: seg.punches.length > 0 && !seg.missing.includes(p), text: seg.punches.length ? t('atUx.load.count', { n: seg.punches.length }) : t('atUx.load.none') };
    if (p === 'chops') return { ok: seg.chops.length > 0 && !seg.missing.includes(p), text: seg.chops.length ? t('atUx.load.count', { n: seg.chops.length }) : t('atUx.load.none') };
    const i = CHIRP_ORDER.indexOf(p);
    const runs = seg.chirp.filter((c) => c.axis === i);
    const full = runs.find((c) => c.complete);
    if (full) return { ok: true, text: t('atUx.load.sweep', { s: Math.round(full.seconds) }) };
    return { ok: false, text: runs.length ? t('atUx.load.short') : t('atUx.load.none') };
  };
  const list = `<ul class="tu-found">${parts
    .map((p) => {
      const v = value(p);
      return `<li data-ok="${v.ok ? 1 : 0}"><span class="tu-key" data-k="${p === 'punches' ? 'punch' : p === 'chops' ? 'chop' : p}" aria-hidden="true"></span><span>${partLabel(p)}</span><span class="tu-val mono">${v.ok ? icon('check', 13) : ''}${v.text}</span></li>`;
    })
    .join('')}</ul>`;
  const miss = parts.filter((p) => !value(p).ok);
  let msg: string;
  if (chirp && !r.chirp) msg = `<p class="pw-msg warn">${t('atUx.load.noChirp')}</p>`;
  else if (!miss.length) msg = `<p class="pw-msg ok">${t('atUx.load.allFound')}</p>`;
  else
    msg = `<ul class="tu-miss">${miss.map((p) => `<li>${p === 'punches' || p === 'chops' ? t(k(`atUx.load.missing.${p}`)) : t('atUx.load.missing.axis', { axis: AXIS_LABEL[p]! })}</li>`).join('')}</ul><p class="pw-hint">${t('atUx.load.partial')}</p>`;
  const more = vm.expert && !vm.chirpLog ? qualityBlock(r.quality) : '';
  return `${title}${file}
    <section class="tu-found-wrap" aria-labelledby="tu-found-h"><h3 id="tu-found-h" class="tu-h3">${t('atUx.load.found')}</h3>${tl}${list}</section>
    ${msg}${more}
    <div class="tu-actions">${btn('goto', `${t('atUx.load.see')} ${icon('arrowRight', 16)}`, 'light', { arg: 'propose', big: true })}${btn('fly-again', t('atUx.load.flyAgain'), 'ghost')}</div>`;
}
