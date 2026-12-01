/**
 * Autotune PID, result of a CHIRP flight in plain words: one verdict per axis (good / needs work / no data) with the
 * reason as a code, the "was -> will be" rows of the proposed change, and the check which axes the log covers.
 * Pure (no DOM, no i18n): screens/autotune-result.ts translates the codes (atUx.res.*). It only reads the numbers the
 * chirp analysis already produced (analysis/chirp.ts); no thresholds of its own beyond those exported there.
 */
import type { ChirpAxis } from '../analysis/chirp';
import { COH_MIN, PM_GOOD_DEG, S_MAX_FAIR_DB, T_PEAK_FAIR_DB } from '../analysis/chirp';
import type { AutotuneResult } from '../analysis/autotune';
import { parseSet } from './state';
import type { BasicPlan } from './verdict';

export type AxisName = 'roll' | 'pitch' | 'yaw';
export const AXES: AxisName[] = ['roll', 'pitch', 'yaw'];

export type AxisCode = 'good' | 'goodNoPm' | 'sensHigh' | 'sensLow' | 'lowPm' | 'tPeak' | 'missing';

export interface AxisVerdict {
  axis: AxisName;
  /** good = rating good; improve = fair / bad; missing = the log has no sweep for this axis. */
  level: 'good' | 'improve' | 'missing';
  code: AxisCode;
  params: Record<string, string | number>;
  /** The measurement was noisy (coherence under the limit): the sentence gets a caveat. */
  noisy: boolean;
}

/** True when the analysed flight is a CHIRP flight: the chirp result is then the main one, not the step response. */
export function isChirpLog(r: Pick<AutotuneResult, 'chirp' | 'chirpSession' | 'session' | 'steps'>): boolean {
  if (!r.chirp) return false;
  return r.chirpSession === r.session || !r.steps.some((s) => s.best);
}

/** Why an axis needs work, most specific first (the order of the advice rules in analysis/chirp.ts). */
export function axisVerdict(axis: AxisName, ax: ChirpAxis | null): AxisVerdict {
  if (!ax) return { axis, level: 'missing', code: 'missing', params: {}, noisy: false };
  const pm = ax.phaseMarginDeg === null ? null : Math.round(ax.phaseMarginDeg);
  const noisy = ax.coherence < COH_MIN;
  if (ax.rating === 'good') return { axis, level: 'good', code: pm === null ? 'goodNoPm' : 'good', params: pm === null ? {} : { pm }, noisy };
  let code: AxisCode;
  let hz = Math.round(ax.sMaxHz);
  if (ax.sMaxDb > S_MAX_FAIR_DB) code = ax.sMaxHz >= 1.2 * (ax.crossoverHz ?? 40) ? 'sensHigh' : 'sensLow';
  else if (ax.phaseMarginDeg !== null && ax.phaseMarginDeg < PM_GOOD_DEG) code = 'lowPm';
  else {
    code = ax.tPeakDb > T_PEAK_FAIR_DB ? 'tPeak' : 'lowPm';
    hz = Math.round(ax.tPeakHz);
  }
  return { axis, level: 'improve', code, params: { hz, pm: pm ?? '?' }, noisy };
}

export const axisVerdicts = (r: Pick<AutotuneResult, 'chirp'>): AxisVerdict[] => AXES.map((a, i) => axisVerdict(a, r.chirp?.axes[i] ?? null));

/** Which axes the log has a sweep for, and which are missing. */
export function axesCovered(r: Pick<AutotuneResult, 'chirp'>): { have: AxisName[]; missing: AxisName[] } {
  const have = AXES.filter((_, i) => !!r.chirp?.axes[i]);
  return { have, missing: AXES.filter((a) => !have.includes(a)) };
}

export interface PlanRow {
  /** Raw CLI key, or a slider variable: the screen turns it into a label. */
  key: string;
  kind: 'slider' | 'pid';
  axis?: AxisName;
  term?: 'P' | 'I' | 'D';
  from: number | null;
  to: number;
}

/** "was -> will be" rows of a change plan: slider multipliers (1.00 = Configurator 100) or raw P / I / D per axis. */
export function planRows(r: Pick<AutotuneResult, 'pids' | 'filters'>, plan: Pick<BasicPlan, 'commands'>): PlanRow[] {
  const rows: PlanRow[] = [];
  const sliders = [...r.pids.sliders, ...r.filters.sliders];
  for (const c of plan.commands) {
    const s = parseSet(c);
    if (!s) continue;
    const slider = sliders.find((x) => x.cli === s.key);
    if (slider) {
      rows.push({ key: s.key, kind: 'slider', from: slider.from, to: Number(s.value) / 100 });
      continue;
    }
    const m = /^([pid])_(roll|pitch|yaw)$/.exec(s.key);
    if (!m) continue;
    const axis = m[2] as AxisName;
    const term = m[1]!.toUpperCase() as 'P' | 'I' | 'D';
    const cur = r.pids.axes.find((a) => a.axis === axis)?.current;
    rows.push({ key: s.key, kind: 'pid', axis, term, from: cur ? cur[term.toLowerCase() as 'p' | 'i' | 'd'] : null, to: Number(s.value) });
  }
  return rows;
}
