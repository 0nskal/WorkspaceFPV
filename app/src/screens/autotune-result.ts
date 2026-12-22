/**
 * Autotune PID, step 4 (Result) of the one-log tuning flight: a short summary (what changes as "was -> will be", what
 * is fine), the one main action (apply + put the test settings back), then the three sections PID / Filters /
 * Propwash with their verdict and why. The expert analysis sits in a folded "Details" section. A stick-move log
 * keeps the analysis workspace as the result.
 */
import { t } from '../i18n';
import { escapeHtml } from '../ui/dom';
import { icon } from '../ui/icons';
import { inconsistencies, tuneResult, type PidAxisRow, type Section, type TuneResult } from '../wizard/tune-result';
import { expertWorkspace } from './autotune-expert';
import { btn, fold, h2, k, type ViewModel } from './autotune-flow';

const AXIS = { roll: 'Roll', pitch: 'Pitch', yaw: 'Yaw' } as const;

/** The result of the loaded log plus the merged change, or no change at all when the proposal contradicts itself. */
export function tuneOf(vm: ViewModel): { tr: TuneResult; commands: string[]; problems: string[] } | null {
  if (!vm.run) return null;
  const tr = tuneResult(vm.run.res, { frameIn: vm.st.parts.frameIn });
  const problems = inconsistencies(tr, vm.run.res.settings?.raw ?? {});
  return { tr, commands: problems.length ? [] : tr.commands, problems };
}

/** Why the main action is not possible right now (null = it is). Keys: atFlow.basic.result.block.*. */
export function resultBlock(vm: ViewModel, commands: string[]): string | null {
  const hasChange = commands.length > 0;
  if (!hasChange && !vm.chirp.restoreCmds.length) return null;
  if (hasChange && vm.run?.sample && !vm.facts.demo) return 'sample';
  if (!vm.facts.connected) return 'needFc';
  if (vm.facts.armed) return 'armed';
  if (hasChange && vm.mismatch.length) return 'mismatch';
  if (hasChange && !vm.st.backup) return 'needBackup';
  return null;
}

const levelTag = (s: Section) => `<span class="tu-tag" data-s="${s.level === 'good' ? 'ok' : s.level === 'improve' ? 'warn' : 'dim'}">${t(k(`atUx.res.level.${s.level}`))}</span>`;

function rowLabel(key: string, axis?: string): string {
  return t(k(`atUx.res.row.${key}`), axis ? { axis: AXIS[axis as keyof typeof AXIS] } : {});
}

function changeTable(tr: TuneResult): string {
  const rows = [tr.pid, tr.filters, tr.propwash].flatMap((s) => s.rows.map((r) => ({ s, r })));
  if (!rows.length) return `<p class="tu-line">${t('atUx.res.summary.noChange')}</p>`;
  return `<table class="tu-was"><thead><tr><th scope="col"><span class="sr-only">${t('atUx.res.summary.change')}</span></th><th scope="col">${t('atUx.res.was')}</th><th aria-hidden="true"></th><th scope="col">${t('atUx.res.will')}</th></tr></thead>
    <tbody>${rows.map(({ s, r }) => `<tr><th scope="row"><small>${t(k(`atUx.res.${s.id}.title`))}</small>${escapeHtml(rowLabel(r.key, r.axis))}</th><td class="mono">${escapeHtml(r.from)}</td><td aria-hidden="true">${icon('arrowRight', 13)}</td><td class="mono"><b>${escapeHtml(r.to)}</b></td></tr>`).join('')}</tbody></table>
    ${tr.pid.rows.length ? `<p class="pw-hint">${t('atUx.res.approx')}</p>` : ''}`;
}

function goodList(tr: TuneResult): string {
  const items: string[] = [];
  const okAxes = tr.pid.axes.filter((a) => a.status === 'ok' && a.factor === null).map((a) => AXIS[a.axis]);
  if (tr.pid.level === 'good') items.push(t('atUx.res.pid.title'));
  else if (okAxes.length) items.push(`${t('atUx.res.pid.title')}: ${okAxes.join(', ')}`);
  if (tr.filters.level === 'good') items.push(t('atUx.res.filters.title'));
  if (tr.propwash.level === 'good') items.push(t('atUx.res.propwash.title'));
  return items.length ? `<ul class="tu-good">${items.map((x) => `<li>${icon('check', 14)}<span>${escapeHtml(x)}</span></li>`).join('')}</ul>` : `<p class="tu-line dim">${t('atUx.res.summary.none')}</p>`;
}

function axisRow(a: PidAxisRow): string {
  const state = t(k(`atUx.res.pid.axis.${a.reason}`));
  const s = a.status === 'ok' ? 'ok' : a.status === 'improve' ? 'warn' : a.status === 'risky' ? 'hot' : 'dim';
  const pm = a.pmDeg === null ? '—' : `${Math.round(a.pmDeg)}°`;
  const ms = a.msAbs === null ? '—' : a.msAbs.toFixed(2);
  const change = a.factor === null ? `<span class="dim">${t('atUx.res.pid.unchanged')}</span>` : `${a.from ? `${a.from[0]} / ${a.from[1]} ` : ''}${icon('arrowRight', 12)} <b>${a.to ? `${a.to[0]} / ${a.to[1]}` : `×${a.factor.toFixed(2)}`}</b>`;
  const shared = a.shared ? `<small class="tu-shared">${t('atUx.res.pid.shared', { other: AXIS[a.shared] })}</small>` : '';
  return `<tr data-s="${s}"><th scope="row">${AXIS[a.axis]}</th><td><span class="tu-dot" aria-hidden="true"></span>${escapeHtml(state)}</td><td class="mono">${pm}</td><td class="mono">${ms}</td><td class="mono">${change}${shared}</td></tr>`;
}

function section(s: Section, extra = ''): string {
  const p = { ...s.params };
  if (typeof p['axis'] === 'string' && p['axis']) p['axis'] = AXIS[p['axis'] as keyof typeof AXIS] ?? p['axis'];
  const source = t(k(`atUx.res.${s.id}.source`), p);
  const notes = s.notes.map((n) => `<li>${t(k(`atUx.res.note.${n}`))}</li>`).join('');
  return `<section class="tu-sec" data-level="${s.level}" aria-labelledby="tu-sec-${s.id}">
      <header><h3 id="tu-sec-${s.id}">${t(k(`atUx.res.${s.id}.title`))}</h3><span class="tu-src">${escapeHtml(source)}</span>${levelTag(s)}</header>
      <p>${escapeHtml(t(k(`atUx.res.${s.id}.code.${s.code}`), p))}</p>${extra}
      ${notes ? `<ul class="tu-notes">${notes}</ul>` : ''}
    </section>`;
}

function chirpResult(vm: ViewModel): string {
  const run = vm.run!;
  const tu = tuneOf(vm)!;
  const { tr, commands, problems } = tu;
  const block = resultBlock(vm, commands);
  const hasChange = commands.length > 0;
  const hasRestore = vm.chirp.restoreCmds.length > 0;
  const applied = (vm.rounds[vm.rounds.length - 1]?.applied.length ?? 0) > 0;
  const name = `<span class="mono">${escapeHtml(run.name)}</span>${run.sample ? ` <span class="tu-tag" data-s="dim">${t('atUx.res.sample')}</span>` : ''}`;
  const mainLabel = hasChange && hasRestore ? t('atUx.res.applyRestore') : hasChange ? t('atUx.res.apply') : t('atUx.res.restoreMain');
  const actions =
    hasChange || hasRestore
      ? `<div class="tu-decide">
          <div class="tu-actions">${btn('apply-restore', mainLabel, 'light', { icon: 'arrowUp', disabled: !!block, big: true })}
            ${hasChange && hasRestore ? btn('chirp-restore', t('atUx.res.restoreOnly'), 'ghost', { disabled: !vm.facts.connected || vm.facts.armed }) : ''}
            ${hasChange ? btn('copy-tune', t('atFlow.propose.copy'), 'ghost', { icon: 'copy' }) : ''}
            ${btn('ai-review', t('atFlow.propose.askAi'), 'ghost', { icon: 'chip', disabled: !vm.aiReady })}</div>
          ${block ? `<p class="pw-why">${t(k(`atFlow.basic.result.block.${block}`))}</p>` : ''}
          ${hasChange ? `<p class="tu-warn">${icon('alert', 15)}<span>${t('atUx.res.firstFlight')}</span></p>` : ''}
          ${hasRestore ? `<p class="pw-hint">${t('atUx.res.pending')}</p>` : ''}
        </div>`
      : '';
  const done = (vm.chirp.restored && !hasRestore) || applied
    ? `<div class="tu-done" role="status">${icon('check', 18)}<div><b>${t('atUx.res.restoredDone')}</b><p>${t('atUx.res.next')}</p></div>${btn('fly-again', t('atUx.res.again'), 'light', { icon: 'play' })}</div>`
    : '';
  const pidTable = `<table class="tu-axes-t"><thead><tr><th scope="col">${t('atUx.res.pid.head.axis')}</th><th scope="col">${t('atUx.res.pid.head.state')}</th><th scope="col">${t('atUx.res.pid.head.pm')}</th><th scope="col">${t('atUx.res.pid.head.ms')}</th><th scope="col">${t('atUx.res.pid.head.change')}</th></tr></thead><tbody>${tr.pid.axes.map(axisRow).join('')}</tbody></table>`;
  const details = fold(vm, 'result', t('atUx.res.details'), `<p class="pw-hint">${t('atUx.res.detailsLead')}</p>${expertWorkspace(vm, { bar: false })}`);
  return `${h2(t('atUx.res.title'), `${t('atUx.res.lead', { name: '' })}${name} ${btn('pick', t('atUx.load.another'), 'linkish')}`)}
    ${problems.length ? `<p class="pw-msg err" role="alert">${escapeHtml(t('atUx.res.blocked', { why: problems.join('; ') }))}</p>` : ''}
    ${done}
    <div class="tu-sum">
      <section class="tu-sum-change" aria-labelledby="tu-sum-c"><h3 id="tu-sum-c" class="tu-h3">${t(applied ? 'atUx.res.summary.applied' : 'atUx.res.summary.change')}</h3>${changeTable(tr)}</section>
      <section class="tu-sum-good" aria-labelledby="tu-sum-g"><h3 id="tu-sum-g" class="tu-h3">${t('atUx.res.summary.good')}</h3>${goodList(tr)}</section>
    </div>
    ${done ? '' : actions}
    <div class="tu-secs">${section(tr.pid, pidTable)}${section(tr.filters)}${section(tr.propwash)}</div>
    ${done ? '' : `<div class="tu-next"><p class="pw-hint">${t('atUx.res.next')}</p>${btn('fly-again', t('atUx.res.again'), 'ghost', { icon: 'play' })}</div>`}
    <div class="tu-detail">${details}</div>`;
}

/** Result step body: the tuning-flight layout, or the analysis workspace for a stick-move log. */
export function resultView(vm: ViewModel): string {
  if (!vm.run) return `${h2(t('atUx.res.title'))}<p class="pw-empty">${t('atFlow.block.needLog')}</p>`;
  return vm.chirpLog ? chirpResult(vm) : expertWorkspace(vm);
}
