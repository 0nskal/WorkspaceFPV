/**
 * Autotune PID, step 4 (Result). A CHIRP flight gets a plain verdict per axis first, then the proposed change as
 * "was -> will be" and one main action that applies it and puts the test settings back. The expert analysis (Bode,
 * S / T, tabs) sits in a "Details" section. A stick-move log keeps the analysis workspace as the result.
 */
import { fmtNum, t } from '../i18n';
import { escapeHtml } from '../ui/dom';
import { icon } from '../ui/icons';
import { axisVerdicts, planRows, type AxisVerdict, type PlanRow } from '../wizard/chirp-result';
import { basicPlan, type BasicPlan } from '../wizard/verdict';
import { expertWorkspace } from './autotune-expert';
import { btn, chip, fold, h2, k, type ViewModel } from './autotune-flow';

/** Why the main action is not possible right now (null = it is). Keys: atFlow.basic.result.block.*. */
export function resultBlock(vm: ViewModel, plan: BasicPlan): string | null {
  const hasChange = plan.kind === 'change';
  if (!hasChange && !vm.chirp.restoreCmds.length) return null;
  if (hasChange && vm.run?.sample && !vm.facts.demo) return 'sample';
  if (!vm.facts.connected) return 'needFc';
  if (vm.facts.armed) return 'armed';
  if (hasChange && vm.mismatch.length) return 'mismatch';
  if (hasChange && !vm.st.backup) return 'needBackup';
  return null;
}

const LIGHT = { good: 'good', improve: 'fair', missing: 'unknown' } as const;
const AXIS = { roll: 'Roll', pitch: 'Pitch', yaw: 'Yaw' } as const;

function verdictRow(v: AxisVerdict): string {
  const why = t(k(`atUx.res.why.${v.code}`), v.params) + (v.noisy && v.level !== 'missing' ? t('atUx.res.why.noisy') : '');
  const cls = LIGHT[v.level];
  return `<li class="bz-light ${cls}"><span class="bz-dot" aria-hidden="true">${icon(v.level === 'good' ? 'check' : v.level === 'improve' ? 'alert' : 'minus', 16)}</span>
    <div><b>${AXIS[v.axis]}</b><span class="bz-word">${t(k(`atUx.res.verdict.${v.level}`))}</span><p>${escapeHtml(why)}</p></div></li>`;
}

const SLIDERS = new Set(['simplified_master_multiplier', 'simplified_pi_gain', 'simplified_i_gain', 'simplified_d_gain', 'simplified_feedforward_gain', 'simplified_pitch_d_gain', 'simplified_pitch_pi_gain', 'simplified_dterm_filter_multiplier', 'simplified_gyro_filter_multiplier']);

function rowHtml(r: PlanRow): string {
  const label = r.kind === 'pid' ? `${AXIS[r.axis!]} ${r.term}` : SLIDERS.has(r.key) ? t(k(`atUx.res.slider.${r.key}`)) : r.key;
  const n = (v: number | null) => (v === null ? '—' : fmtNum(v, r.kind === 'slider' ? 2 : 0));
  return `<tr><th scope="row">${escapeHtml(label)}</th><td class="mono">${n(r.from)}</td><td>${icon('arrowRight', 14)}</td><td class="mono"><b>${n(r.to)}</b></td></tr>`;
}

function planPanel(vm: ViewModel, plan: BasicPlan): string {
  const res = vm.run!.res;
  let body: string;
  if (plan.kind === 'change') {
    const rows = planRows(res, plan);
    body = `<table class="pw-was"><thead><tr><th></th><th scope="col">${t('atUx.res.plan.was')}</th><th></th><th scope="col">${t('atUx.res.plan.will')}</th></tr></thead><tbody>${rows.map(rowHtml).join('')}</tbody></table>
      ${plan.conservative ? `<p class="pw-hint">${t('atUx.res.plan.conservative')}</p>` : ''}`;
  } else body = `<p class="pw-lead2">${t(plan.reason === 'poorLog' ? 'atUx.res.plan.poor' : vm.chirp.restoreCmds.length ? 'atUx.res.plan.keep' : 'atUx.res.plan.none')}</p>`;
  return `<div class="pw-panel"><div class="pw-cap mono"><span>${t('atUx.res.plan.title')}</span></div>${body}</div>`;
}

function chirpResult(vm: ViewModel): string {
  const run = vm.run!;
  const res = run.res;
  const plan = basicPlan(res);
  const block = resultBlock(vm, plan);
  const hasChange = plan.kind === 'change';
  const hasRestore = vm.chirp.restoreCmds.length > 0;
  const verdicts = axisVerdicts(res);
  const file = `<div class="pw-file"><span class="at-sq"></span><span class="mono">${escapeHtml(run.name)}</span>${run.sample ? chip('info', t('atUx.res.sample')) : ''}
      <span class="pw-btns">${btn('pick', t('atUx.load.another'), 'ghost', { icon: 'download' })}</span></div>`;
  const mainLabel = hasChange && hasRestore ? t('atUx.res.applyRestore') : hasChange ? t('atUx.res.apply') : t('atUx.res.restoreMain');
  const actions = hasChange || hasRestore
    ? `<div class="pw-btns nowrap">${btn('apply-restore', mainLabel, 'light', { icon: 'arrowUp', disabled: !!block, big: true })}
        ${hasChange && hasRestore ? btn('chirp-restore', t('atUx.res.restoreOnly'), 'ghost', { disabled: !vm.facts.connected || vm.facts.armed }) : ''}
        ${hasChange ? btn('copy-basic', t('atFlow.propose.copy'), 'ghost', { icon: 'copy' }) : ''}
        ${btn('ai-review', t('atFlow.propose.askAi'), 'ghost', { icon: 'chip', disabled: !vm.aiReady })}</div>
      ${block ? `<p class="pw-why">${t(k(`atFlow.basic.result.block.${block}`))}</p>` : ''}
      ${hasChange ? `<p class="pw-msg warn">${t('atFlow.firstFlight')}</p>` : ''}`
    : '';
  const done = vm.chirp.restored && !hasRestore ? `<p class="pw-msg ok" role="status">${t('atUx.res.restoredDone')}</p>` : '';
  const details = fold(vm, 'result', `${t('atUx.res.details')}`, `<p class="pw-hint">${t('atUx.res.detailsLead')}</p>${expertWorkspace(vm, { bar: false })}`, vm.expert);
  return `${h2(t('atUx.res.title'), t('atUx.res.leadChirp'))}
    ${file}
    <ul class="bz-lights" aria-label="${escapeHtml(t('atFlow.basic.result.lightsAria'))}">${verdicts.map(verdictRow).join('')}</ul>
    ${planPanel(vm, plan)}
    ${hasRestore ? `<p class="pw-hint">${t('atUx.res.pending')}</p>` : ''}
    ${actions}${done}
    <p class="pw-hint">${t('atUx.res.next')}</p>
    <div class="pw-btns">${btn('fly-again', t('atUx.res.again'), 'ghost', { icon: 'play' })}</div>
    <div class="pw-panel pw-detail">${details}</div>`;
}

/** Result step body: chirp layout, or the analysis workspace for a stick-move log. */
export function resultView(vm: ViewModel): string {
  if (!vm.run) return `${h2(t('atUx.res.title'))}<p class="pw-empty">${t('atFlow.block.needLog')}</p>`;
  return vm.chirpLog ? chirpResult(vm) : expertWorkspace(vm);
}

