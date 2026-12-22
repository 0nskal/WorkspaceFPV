/**
 * PID recommendation from a CHIRP flight (pure logic, no UI).
 *
 * Input is the existing chirp analysis (Bode points of T = gyro / setpoint and L = T / (1 - T)). For every axis the
 * module checks the robustness of the measured loop and, when needed, proposes ONE gain multiplier for P and I together.
 * D and every filter stay untouched on purpose (a weaker D filter is the dangerous direction, and a sweep cannot see
 * D noise). Method after the published description of Betaflight Configurator 2026.6 Autotune (PR #5406): phase
 * margin presets 50 / 60 / 72.5 deg, hard limit Ms <= 2.0, a scan of gain candidates 0.5..2.0 that checks every
 * candidate (Ms is not monotonic in gain), resonance back-off x0.9 / x0.75 before the scan, coherence gates 0.5 and 0.3.
 * Written from the maths and the description, no code copied.
 *
 * Deliberate differences: a round changes the gain by at most +-25 % (the Configurator allows 0.5..2.0 in one pass),
 * missing data gives null (never a boundary value), margins are computed from points with coherence >= 0.5 only and the
 * phase is re-unwrapped over those points only.
 */
import type { ChirpAxis, ChirpResult, ChirpRun } from './chirp';
import type { LogData } from './types';

export type ChirpPreset = 'aggressive' | 'normal' | 'conservative';

export interface ChirpAxisRec {
  axis: 'roll' | 'pitch' | 'yaw';
  status: 'ok' | 'improve' | 'risky' | 'nodata';
  reason: 'lowMargin' | 'highMs' | 'resonance' | 'sluggish' | 'good' | 'lowCoherence' | 'saturated' | 'missing';
  pmDeg: number | null;
  msAbs: number | null;
  crossoverHz: number | null;
  tPeakDb: number | null;
  coherenceOk: boolean;
  /** Proposed multiplier of P and I of this axis (D unchanged); null = no proposal. */
  gainFactor: number | null;
}

export interface ChirpRecommendation {
  preset: ChirpPreset;
  axes: ChirpAxisRec[];
  sliders: { cli: string; from: number; to: number }[];
  cli: string[];
  warnings: Array<'ffOnDuringTest' | 'dmaxOnDuringTest' | 'lowCoherence' | 'saturation' | 'pmUpperBound' | 'firstFlightDisarm'>;
}

export interface ChirpCurrent {
  /** CLI values as in the FC (x100), e.g. simplified_pi_gain = 100; in raw mode p_roll, i_roll, ... */
  sliders: Record<string, number>;
  simplifiedMode: boolean;
  ffZero: boolean;
  dmaxOff: boolean;
  /** Share of chirp samples with a saturated motor, per axis (see chirpSaturation); null / absent = unknown. */
  saturation?: (number | null)[];
  /** Axes that have a D term (default roll and pitch). With D the phase margin from T / (1 - T) is an upper bound. */
  dAxes?: [boolean, boolean, boolean];
}

/** Phase margin targets [deg] (Betaflight Configurator 2026.6 Autotune presets, PR #5406). */
export const PM_TARGET_DEG: Record<ChirpPreset, number> = { aggressive: 50, normal: 60, conservative: 72.5 };
/** Hard robustness limit max|S| (6.02 dB), same source. */
export const MS_MAX = 2.0;
/** Maximum change of P and I in one round (heuristic: more careful than the Configurator, D is not scaled). */
export const ROUND_LIMIT = 0.25;
/** Gain candidate step of the scan. */
const SCAN_STEP = 0.01;
/** Coherence gates (Betaflight Configurator 2026.6): margins, crossover, Ms / T and S peaks. */
const COH_MARGIN = 0.5;
const COH_PEAK = 0.3;
/** Resonance back-off thresholds of |T| peak [dB] and multipliers (same source). */
const RES_MID_DB = 3;
const RES_HIGH_DB = 6;
/** Tolerance below the preset before an axis counts as needing a change [deg]. */
const PM_TOLERANCE = 5;
/** PM below this is risky whatever the preset (heuristic, PIDscope bad axes 23-29 deg, threshold 35). */
const PM_RISKY_DEG = 35;
/** Headroom and low crossover that make an axis sluggish (heuristic, not from a source). */
const SLUGGISH_PM_MARGIN = 8;
const SLUGGISH_CROSSOVER_HZ = 25;
/** Share of saturated chirp samples above which the axis is not trusted (PIDscope uses 1 %). */
const SATURATION_MAX = 0.01;
/** Slider limits: firmware maximum 200, Configurator minimum 25. */
const SLIDER_MIN = 25;
const SLIDER_MAX = 200;
const MIN_COHERENT_POINTS = 5;

const AXES = ['roll', 'pitch', 'yaw'] as const;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round1 = (v: number) => Math.round(v * 10) / 10;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/** Share of samples of each chirp axis where any motor sits at >= 98 % of its output range (null = unknown). */
export function chirpSaturation(log: LogData, runs: ChirpRun[]): (number | null)[] {
  const range = log.motorRange;
  if (!range || !log.motor.length || range[1] <= range[0]) return [null, null, null];
  const lim = range[0] + 0.98 * (range[1] - range[0]);
  return [0, 1, 2].map((a) => {
    let n = 0;
    let hit = 0;
    for (const r of runs) {
      if (r.axis !== a) continue;
      for (let i = r.i0; i < r.i1; i++) {
        n++;
        for (const m of log.motor) {
          if (m[i]! >= lim) {
            hit++;
            break;
          }
        }
      }
    }
    return n ? hit / n : null;
  });
}

interface LPoint {
  idx: number;
  hz: number;
  mag: number;
  /** Phase [deg], unwrapped over the coherent points only. */
  ph: number;
}

/** Open-loop points with coherence >= 0.5 in 2..500 Hz (below 2 Hz and noisy bins are left out of the unwrap). */
function loopPoints(ax: ChirpAxis): LPoint[] {
  const out: LPoint[] = [];
  let prev: number | null = null;
  let off = 0;
  ax.bode.forEach((p, idx) => {
    if (p.coh < COH_MARGIN || p.hz < 2 || p.hz > 500 || !Number.isFinite(p.lDb) || !Number.isFinite(p.lDeg)) return;
    let ph = ((((p.lDeg + 180) % 360) + 360) % 360) - 180;
    if (prev !== null) {
      while (ph + off - prev > 180) off -= 360;
      while (ph + off - prev < -180) off += 360;
    }
    ph += off;
    prev = ph;
    out.push({ idx, hz: p.hz, mag: 10 ** (p.lDb / 20), ph });
  });
  return out;
}

interface Margins {
  ms: number;
  pm: number | null;
  crossoverHz: number | null;
}

/** Ms and phase margin of the loop scaled by k. */
function marginsAt(pts: LPoint[], k: number): Margins {
  let ms = 0;
  for (const p of pts) {
    const re = 1 + k * p.mag * Math.cos((p.ph * Math.PI) / 180);
    const im = k * p.mag * Math.sin((p.ph * Math.PI) / 180);
    const s = 1 / Math.max(Math.hypot(re, im), 1e-9);
    if (s > ms) ms = s;
  }
  let pm: number | null = null;
  let crossoverHz: number | null = null;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    if (b.idx !== a.idx + 1) continue; // only neighbouring bins, no interpolation across a gap
    const ma = k * a.mag;
    const mb = k * b.mag;
    if (ma >= 1 && mb < 1) {
      const t = ma === mb ? 0 : Math.log(ma) / (Math.log(ma) - Math.log(mb));
      crossoverHz = 10 ** (Math.log10(a.hz) + t * (Math.log10(b.hz) - Math.log10(a.hz)));
      pm = 180 + a.ph + t * (b.ph - a.ph);
      break;
    }
  }
  return { ms, pm, crossoverHz };
}

/** |T| peak [dB] over points with coherence >= 0.3 (0..500 Hz), or null without such points. */
function tPeak(ax: ChirpAxis): number | null {
  let best: number | null = null;
  for (const p of ax.bode) {
    if (p.coh < COH_PEAK || p.hz > 500 || !Number.isFinite(p.tDb)) continue;
    if (best === null || p.tDb > best) best = p.tDb;
  }
  return best;
}

interface AxisEval {
  rec: ChirpAxisRec;
  /** Proposed factor (null = none). */
  factor: number | null;
}

function evalAxis(index: 0 | 1 | 2, ax: ChirpAxis | null, preset: ChirpPreset, saturation: number | null): AxisEval {
  const axis = AXES[index];
  const empty = (reason: ChirpAxisRec['reason'], extra: Partial<ChirpAxisRec> = {}): AxisEval => ({
    rec: { axis, status: 'nodata', reason, pmDeg: null, msAbs: null, crossoverHz: null, tPeakDb: null, coherenceOk: false, gainFactor: null, ...extra },
    factor: null,
  });
  if (!ax) return empty('missing');
  const pts = loopPoints(ax);
  const cur = marginsAt(pts, 1);
  const tp = tPeak(ax);
  const coherenceOk = pts.length >= MIN_COHERENT_POINTS && cur.crossoverHz !== null && cur.pm !== null;
  const measured = {
    pmDeg: cur.pm === null ? null : round1(cur.pm),
    msAbs: pts.length ? Math.round(cur.ms * 100) / 100 : null,
    crossoverHz: cur.crossoverHz === null ? null : round1(cur.crossoverHz),
    tPeakDb: tp === null ? null : round1(tp),
    coherenceOk,
  };
  if (saturation !== null && saturation > SATURATION_MAX) return empty('saturated', measured);
  if (!coherenceOk) return empty('lowCoherence', { ...measured, pmDeg: null, msAbs: null, crossoverHz: null });

  const pmTarget = PM_TARGET_DEG[preset];
  const pm = cur.pm!;
  // resonance back-off of the closed loop, applied as a ceiling of the scan (before the scan, not multiplied after it)
  const backoff = tp !== null && tp > RES_HIGH_DB ? 0.75 : tp !== null && tp > RES_MID_DB ? 0.9 : 1;
  const sluggish = index !== 2 && pm >= pmTarget + SLUGGISH_PM_MARGIN && cur.crossoverHz! < SLUGGISH_CROSSOVER_HZ;
  let reason: ChirpAxisRec['reason'];
  let status: ChirpAxisRec['status'] = 'improve';
  if (cur.ms > MS_MAX) {
    reason = 'highMs';
    status = 'risky';
  } else if (pm < pmTarget - PM_TOLERANCE) {
    reason = 'lowMargin';
    if (pm < PM_RISKY_DEG) status = 'risky';
  } else if (backoff < 1) {
    reason = 'resonance';
  } else if (sluggish) {
    reason = 'sluggish';
  } else {
    return { rec: { axis, status: 'ok', reason: 'good', ...measured, gainFactor: null }, factor: null };
  }

  // scan every candidate in the allowed window; resonance and margin problems never raise the gain
  const lo = 1 - ROUND_LIMIT;
  const hi = reason === 'sluggish' ? 1 + ROUND_LIMIT : Math.min(1, backoff);
  let best: number | null = null;
  let least: { k: number; cost: number } | null = null;
  for (let k = lo; k <= hi + 1e-9; k += SCAN_STEP) {
    const kk = Math.round(k * 100) / 100;
    const m = marginsAt(pts, kk);
    const cost = Math.max(0, m.ms - MS_MAX) * 50 + (m.pm === null ? 90 : Math.max(0, pmTarget - m.pm));
    if (m.ms <= MS_MAX && m.pm !== null && m.pm >= pmTarget) best = kk; // largest valid candidate
    if (!least || cost < least.cost - 1e-9) least = { k: kk, cost };
  }
  let factor = best ?? least?.k ?? null;
  if (best === null && least) {
    // nothing meets the criteria inside the window: take the least bad one, but only if it beats the current loop
    const curCost = Math.max(0, cur.ms - MS_MAX) * 50 + Math.max(0, pmTarget - pm);
    if (least.cost >= curCost - 1e-9) factor = null;
  }
  if (factor !== null && Math.abs(factor - 1) < 0.005) factor = null;
  if (factor === null && reason === 'sluggish') return { rec: { axis, status: 'ok', reason: 'good', ...measured, gainFactor: null }, factor: null };
  return { rec: { axis, status, reason, ...measured, gainFactor: factor === null ? null : round3(factor) }, factor };
}

/** Recommendation for the next chirp round. Nothing here is written to the FC; the UI decides. */
export function recommendFromChirp(analysis: ChirpResult, current: ChirpCurrent, preset: ChirpPreset = 'normal'): ChirpRecommendation {
  const dAxes = current.dAxes ?? [true, true, false];
  const evals = ([0, 1, 2] as const).map((i) => evalAxis(i, analysis.axes[i], preset, current.saturation?.[i] ?? null));
  const sliders: ChirpRecommendation['sliders'] = [];
  const cli: string[] = [];
  const targets = evals.map((e) => e.factor);

  if (current.simplifiedMode) {
    // simplified_pi_gain scales P and I of all three axes, simplified_pitch_pi_gain only pitch (on top of the global one).
    // So roll and yaw share one factor: roll sets it, yaw can only pull it down (safety), pitch gets the remainder.
    const curPi = current.sliders.simplified_pi_gain ?? 100;
    const curPitch = current.sliders.simplified_pitch_pi_gain ?? 100;
    let g = targets[0] ?? 1;
    if (targets[2] !== null && targets[2] < g) g = targets[2];
    const newPi = clamp(Math.round(curPi * g), SLIDER_MIN, SLIDER_MAX);
    const gEff = newPi / curPi;
    const pitchWanted = targets[1] ?? 1;
    const newPitch = clamp(Math.round((curPitch * pitchWanted) / gEff), SLIDER_MIN, SLIDER_MAX);
    const pitchEff = gEff * (newPitch / curPitch);
    if (newPi !== curPi) {
      sliders.push({ cli: 'simplified_pi_gain', from: curPi, to: newPi });
      cli.push(`set simplified_pi_gain = ${newPi}`);
    }
    if (newPitch !== curPitch) {
      sliders.push({ cli: 'simplified_pitch_pi_gain', from: curPitch, to: newPitch });
      cli.push(`set simplified_pitch_pi_gain = ${newPitch}`);
    }
    if (cli.length) cli.push('simplified_tuning apply');
    const eff = [gEff, pitchEff, gEff];
    evals.forEach((e, i) => {
      if (e.rec.status === 'nodata') return;
      const f = eff[i]!;
      e.rec.gainFactor = Math.abs(f - 1) < 0.005 ? null : round3(f);
    });
  } else {
    evals.forEach((e, i) => {
      const f = targets[i];
      if (f === null || f === undefined) return;
      const ax = AXES[i]!;
      for (const term of ['p', 'i'] as const) {
        const key = `${term}_${ax}`;
        const from = current.sliders[key];
        if (from === undefined || !Number.isFinite(from)) continue;
        const to = clamp(Math.round(from * f), 0, 250);
        if (to !== from) cli.push(`set ${key} = ${to}`);
      }
    });
  }

  const warnings: ChirpRecommendation['warnings'] = [];
  if (!current.ffZero || analysis.ffOn) warnings.push('ffOnDuringTest');
  if (!current.dmaxOff) warnings.push('dmaxOnDuringTest');
  if (evals.some((e) => e.rec.reason === 'lowCoherence')) warnings.push('lowCoherence');
  if (evals.some((e) => e.rec.reason === 'saturated')) warnings.push('saturation');
  if (evals.some((e, i) => e.rec.status !== 'nodata' && dAxes[i])) warnings.push('pmUpperBound');
  if (cli.length) warnings.push('firstFlightDisarm');

  return { preset, axes: evals.map((e) => e.rec), sliders, cli, warnings };
}
