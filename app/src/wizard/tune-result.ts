/**
 * Autotune PID, result of the one-log tuning flight: three sections with a verdict and a proposal each, all from the
 * same log, and one merged change set.
 * - PID: from the CHIRP sweeps (analysis/chirp-recommend.ts): P and I per axis, D untouched. Never from the step
 *   response for a chirp log.
 * - Filters: noise vs throttle from the punches (analysis/filters.ts), only changes that keep or add filtering. A weaker
 *   D filter is never proposed (Betaflight safety rule); without the unfiltered gyro (a chirp log has none) the gyro
 *   filter is not weakened either.
 * - Propwash: from the chops (analysis/propwash.ts); the only automatic change is dynamic idle when it is off.
 * Pure (no DOM, no i18n): codes are translated by screens/autotune-result.ts (atUx.res.*).
 */
import { sliderCli } from '../analysis/advice';
import type { AutotuneResult } from '../analysis/autotune';
import type { ChirpAxisRec } from '../analysis/chirp-recommend';
import { dynIdleFor } from '../analysis/pidrec';
import type { FlightPart } from '../analysis/tune-flight';
import { parseSet } from './state';
import { mergeCommands } from './verdict';

export type SectionId = 'pid' | 'filters' | 'propwash';
export type Level = 'good' | 'improve' | 'hold' | 'missing';
type AxisName = 'roll' | 'pitch' | 'yaw';
const AXES: AxisName[] = ['roll', 'pitch', 'yaw'];

export interface ChangeRow {
  /** atUx.res.row.<key> (label), with `axis` for per-axis rows. */
  key: string;
  axis?: AxisName;
  from: string;
  to: string;
}

export interface PidAxisRow {
  axis: AxisName;
  status: ChirpAxisRec['status'];
  reason: ChirpAxisRec['reason'];
  pmDeg: number | null;
  msAbs: number | null;
  crossoverHz: number | null;
  /** Multiplier of P and I this axis gets after the change (null = unchanged). */
  factor: number | null;
  /**
   * Why the axis changes although its own verdict does not ask for it (or less than it asks): roll and yaw share one
   * slider (simplified_pi_gain), so the other axis moves it too.
   */
  shared: AxisName | null;
  /** P / I before and (approximately) after. */
  from: [number, number] | null;
  to: [number, number] | null;
}

export interface Section {
  id: SectionId;
  level: Level;
  /** atUx.res.<id>.code.<code>. */
  code: string;
  params: Record<string, string | number>;
  commands: string[];
  rows: ChangeRow[];
  /** Extra one-line notes: atUx.res.note.<code>. */
  notes: string[];
}

export interface TuneResult {
  pid: Section & { axes: PidAxisRow[] };
  filters: Section;
  propwash: Section;
  /** Every change in one list (slider apply once, after every `set`). */
  commands: string[];
  /** Parts of the flight that are missing in the log. */
  missing: FlightPart[];
}

/** Filter advice that keeps or adds filtering, or follows the motors; everything that weakens filtering stays out. */
const FILTER_ALLOWED = new Set(['filters.rpmHarmonics', 'filters.rpmResidual', 'filters.rpmMinHz', 'filters.dynNotch', 'filters.gyroLower', 'filters.dtermLower']);

const fmt = (v: number | string | undefined | null, d = 0) => (v === undefined || v === null || v === '' ? '—' : typeof v === 'number' ? (d ? v.toFixed(d) : String(Math.round(v))) : v);

function pidSection(r: Pick<AutotuneResult, 'chirpRec' | 'chirp' | 'settings'>): TuneResult['pid'] {
  const rec = r.chirpRec;
  const s = r.settings ?? undefined;
  const base = { id: 'pid' as const, params: {}, rows: [] as ChangeRow[], notes: [] as string[] };
  if (!rec || rec.axes.every((a) => a.status === 'nodata'))
    return { ...base, level: 'missing', code: 'noChirp', commands: [], axes: AXES.map((axis) => ({ axis, status: 'nodata', reason: 'missing', pmDeg: null, msAbs: null, crossoverHz: null, factor: null, shared: null, from: null, to: null })) };
  const yawOnSliders = s?.simplified?.mode !== 'rp';
  const slidersMode = rec.cli.includes('simplified_tuning apply');
  const risky = rec.axes.filter((a) => a.status === 'risky').map((a) => a.axis);
  const hold = risky.length > 0;
  const axes: PidAxisRow[] = rec.axes.map((a, i) => {
    const pid = s?.pid?.[a.axis];
    let factor = hold ? null : a.gainFactor;
    // RP mode: the sliders do not touch yaw
    if (slidersMode && a.axis === 'yaw' && !yawOnSliders) factor = null;
    const own = a.status === 'improve';
    const wantsUp = a.reason === 'sluggish';
    let shared: AxisName | null = null;
    if (slidersMode && factor !== null && (a.axis === 'roll' || a.axis === 'yaw')) {
      const other = a.axis === 'roll' ? 'yaw' : 'roll';
      const otherRec = rec.axes.find((x) => x.axis === other);
      const otherWants = otherRec?.status === 'improve';
      if (otherWants && (!own || (wantsUp && factor < 1))) shared = other;
    }
    const from: [number, number] | null = pid ? [pid[0], pid[1]] : null;
    const to: [number, number] | null = from && factor !== null ? [Math.round(from[0] * factor), Math.round(from[1] * factor)] : null;
    void i;
    return { axis: a.axis, status: a.status, reason: a.reason, pmDeg: a.pmDeg, msAbs: a.msAbs, crossoverHz: a.crossoverHz, factor, shared, from, to };
  });
  const notes: string[] = [];
  if (rec.warnings.includes('pmUpperBound')) notes.push('pmUpperBound');
  if (rec.warnings.includes('ffOnDuringTest')) notes.push('ffOn');
  if (rec.warnings.includes('dmaxOnDuringTest')) notes.push('dmaxOn');
  if (rec.warnings.includes('lowCoherence')) notes.push('lowCoherence');
  if (rec.warnings.includes('saturation')) notes.push('saturation');
  if (hold) return { ...base, level: 'hold', code: 'risky', params: { axes: risky.join(', ') }, commands: [], axes, notes };
  const commands = rec.cli;
  const rows: ChangeRow[] = axes
    .filter((a) => a.factor !== null)
    .map((a) => ({ key: 'pi', axis: a.axis, from: a.from ? `${a.from[0]} / ${a.from[1]}` : '×1.00', to: a.to ? `${a.to[0]} / ${a.to[1]}` : `×${a.factor!.toFixed(2)}` }));
  const missing = rec.axes.filter((a) => a.status === 'nodata').map((a) => a.axis);
  if (missing.length) notes.push('axesMissing');
  if (!commands.length) return { ...base, level: missing.length ? 'missing' : 'good', code: missing.length ? 'partial' : 'good', params: { axes: missing.join(', ') }, commands: [], axes, notes };
  const worst = rec.axes.find((a) => a.status === 'improve' && a.reason !== 'sluggish') ?? rec.axes.find((a) => a.status === 'improve');
  return { ...base, level: 'improve', code: worst?.reason ?? 'lowMargin', params: { axis: worst?.axis ?? '' }, commands, rows, axes, notes };
}

function filterSection(r: Pick<AutotuneResult, 'filters' | 'noise' | 'segments' | 'settings'>): Section {
  const base = { id: 'filters' as const, params: {} as Record<string, string | number>, rows: [] as ChangeRow[], notes: [] as string[] };
  const span = r.segments.throttleSpan;
  const highThrottle = !!span && span[1] >= 70;
  if (!r.noise.gyro) return { ...base, level: 'missing', code: 'noGyro', commands: [] };
  if (!highThrottle) return { ...base, level: 'missing', code: 'noPunches', commands: [] };
  const raw = r.settings?.raw ?? {};
  const curCount = r.settings?.dynNotchCount;
  const picked = r.filters.advice.filter((a) => {
    if (!FILTER_ALLOWED.has(a.id) || (a.severity !== 'suggest' && a.severity !== 'warn')) return false;
    if (a.id === 'filters.dynNotch' && curCount !== undefined && Number(a.params?.['n'] ?? 0) < curCount) return false;
    return a.cli.length > 0 || a.sliders.length > 0;
  });
  const commands = mergeCommands(picked.map((a) => (a.sliders.length ? sliderCli(a.sliders) : a.cli)));
  const rows: ChangeRow[] = [];
  for (const a of picked) {
    if (a.sliders.length) for (const sl of a.sliders) rows.push({ key: sl.cli, from: fmt(sl.from ?? 1, 2), to: fmt(sl.to, 2) });
    else
      for (const c of a.cli) {
        const p = parseSet(c);
        if (p) rows.push({ key: p.key, from: fmt(raw[p.key]), to: p.value });
      }
  }
  const noise = r.filters.gyroNoise ?? 'ok';
  base.params = { rms: Math.round(r.noise.gyro.hfRms * 10) / 10, lo: span![0], hi: span![1] };
  if (r.filters.advice.some((a) => a.id === 'filters.rpmEnable')) base.notes.push('rpmOff');
  if (r.filters.advice.some((a) => a.id === 'filters.dtermRaise' || a.id === 'filters.gyroRaise')) base.notes.push('noWeaker');
  if (!commands.length) return { ...base, level: noise === 'noisy' ? 'hold' : 'good', code: noise === 'noisy' ? 'noisyNoFix' : noise, commands: [] };
  const first = picked[0]!.id.replace('filters.', '');
  const p = { ...base.params, ...(picked[0]!.params ?? {}) };
  return { ...base, params: p, level: 'improve', code: first, commands, rows };
}

function propwashSection(r: Pick<AutotuneResult, 'propwash' | 'settings' | 'segments'>, frameIn: number | null): Section {
  const pw = r.propwash;
  const s = r.settings;
  const base = { id: 'propwash' as const, params: { ratio: Math.round((pw.ratio ?? 0) * 10) / 10, events: pw.events, chops: r.segments.chops.length } as Record<string, string | number>, rows: [] as ChangeRow[], notes: [] as string[] };
  if (pw.level === 'noThrottle' || pw.level === 'insufficient') return { ...base, level: 'missing', code: r.segments.chops.length ? 'few' : 'noChops', commands: [] };
  if (pw.level === 'none') return { ...base, level: 'good', code: 'good', commands: [] };
  const cur = s?.dynIdleMinRpm ?? null;
  if (s?.dshotBidir !== false && (cur === null || cur === 0)) {
    const to = dynIdleFor(frameIn ?? 5);
    return { ...base, level: 'improve', code: pw.level, params: { ...base.params, rpm: to }, commands: [`set dyn_idle_min_rpm = ${to}`], rows: [{ key: 'dyn_idle_min_rpm', from: fmt(cur ?? 0), to: String(to) }] };
  }
  return { ...base, level: 'hold', code: pw.level, commands: [], notes: [s?.dshotBidir === false ? 'needBidir' : 'pidFirst'] };
}

export function tuneResult(r: Pick<AutotuneResult, 'chirpRec' | 'chirp' | 'settings' | 'filters' | 'noise' | 'segments' | 'propwash'>, o: { frameIn?: number | null } = {}): TuneResult {
  const pid = pidSection(r);
  const filters = filterSection(r);
  const propwash = propwashSection(r, o.frameIn ?? null);
  return { pid, filters, propwash, commands: mergeCommands([pid.commands, filters.commands, propwash.commands]), missing: r.segments.missing };
}

/**
 * Contradictions between a verdict and its proposal (empty = consistent). Used by the tests and as a last guard in the
 * screen: a result with a problem offers no change at all.
 */
export function inconsistencies(t: TuneResult, current: Record<string, string> = {}): string[] {
  const out: string[] = [];
  for (const s of [t.pid, t.filters, t.propwash]) if (s.level !== 'improve' && s.commands.length) out.push(`${s.id}: ${s.level} with changes`);
  for (const a of t.pid.axes) {
    if (a.factor === null) continue;
    if ((a.reason === 'lowMargin' || a.reason === 'highMs' || a.reason === 'resonance') && a.factor > 1) out.push(`pid ${a.axis}: ${a.reason} but gain up`);
    if (a.status === 'ok' && a.factor !== 1 && !a.shared) out.push(`pid ${a.axis}: good but changed`);
    if (a.reason === 'sluggish' && a.factor < 1 && !a.shared) out.push(`pid ${a.axis}: sluggish but gain down`);
    if (a.status === 'risky' || a.status === 'nodata') out.push(`pid ${a.axis}: ${a.status} with a change`);
  }
  for (const c of t.commands) {
    const p = parseSet(c);
    if (!p) continue;
    if (/^d_(roll|pitch|yaw)$|^simplified_d_gain$|^simplified_pitch_d_gain$/.test(p.key)) out.push(`D changed: ${c}`);
    const was = Number(current[p.key]);
    if (/^(simplified_dterm_filter_multiplier|dterm_lpf[12]_(dyn_)?(static_|min_|max_)?hz)/.test(p.key) && Number.isFinite(was) && Number(p.value) > was) out.push(`weaker D filter: ${c}`);
    if (/^(simplified_gyro_filter_multiplier|gyro_lpf[12]_(dyn_)?(static_|min_|max_)?hz)/.test(p.key) && Number.isFinite(was) && Number(p.value) > was) out.push(`weaker gyro filter: ${c}`);
    if (p.key === 'dyn_notch_count' && Number.isFinite(was) && Number(p.value) < was) out.push(`fewer notches: ${c}`);
  }
  return out;
}
