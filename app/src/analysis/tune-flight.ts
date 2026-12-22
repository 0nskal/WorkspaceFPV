/**
 * One tuning flight in one log: warm-up, throttle punches, throttle chops (propwash) and the CHIRP sweeps of the
 * three axes. This module finds those parts in a log, tells what is missing, keeps the sweeps out of the noise and
 * propwash analysis (a sweep up to hundreds of Hz on the setpoint is not noise) and builds the "current" input of the
 * chirp PID recommendation from the log header. Pure; runs in the analysis worker.
 */
import { findChirpRuns, chirpConfig, type ChirpRun } from './chirp';
import type { ChirpCurrent } from './chirp-recommend';
import type { LogSettings } from './settings';
import { BAD_CHIRP, smoothCentered } from './signals';
import type { LogData } from './types';


/** A punch counts from this throttle [%] held at least PUNCH_MIN_S. */
export const PUNCH_PCT = 85;
export const PUNCH_MIN_S = 0.4;
/** A chop: throttle falls from at least CHOP_FROM_PCT to at most CHOP_TO_PCT within CHOP_MAX_S. */
export const CHOP_FROM_PCT = 45;
export const CHOP_TO_PCT = 20;
export const CHOP_MAX_S = 0.5;
/** Wanted per flight (the flight card asks for three of each; two still give a usable result). */
export const PUNCHES_WANTED = 2;
export const CHOPS_WANTED = 2;

export interface ThrottleEvent {
  /** Start time [s]. */
  t: number;
  /** Length [s] (punch: time above PUNCH_PCT; chop: time of the fall). */
  seconds: number;
  /** Peak throttle of a punch / throttle before a chop [%]. */
  pct: number;
}

export type SegmentKind = 'punch' | 'chop' | 'roll' | 'pitch' | 'yaw';
/** Parts of the flight the result needs; 'roll' / 'pitch' / 'yaw' = a complete sweep of that axis. */
export type FlightPart = 'punches' | 'chops' | 'roll' | 'pitch' | 'yaw';

export interface FlightSegments {
  duration: number;
  punches: ThrottleEvent[];
  chops: ThrottleEvent[];
  /** Sweeps per axis (roll, pitch, yaw), complete or not. */
  chirp: ChirpRun[];
  /** Lowest and highest throttle seen in flight (above idle) [%], or null without a throttle signal. */
  throttleSpan: [number, number] | null;
  /** Parts that are missing or too few; an axis whose only sweep was cut short counts as missing. */
  missing: FlightPart[];
  /** Axes with a sweep that ended before the end frequency (switch off too early). */
  short: Array<'roll' | 'pitch' | 'yaw'>;
  /** Timeline for the UI: [start, end] in seconds per event. */
  timeline: Array<{ kind: SegmentKind; t0: number; t1: number }>;
}

const AXES = ['roll', 'pitch', 'yaw'] as const;

/** Punches and chops from a 0..100 % throttle trace. */
export function throttleEvents(thr: ArrayLike<number>, fs: number): { punches: ThrottleEvent[]; chops: ThrottleEvent[] } {
  const n = thr.length;
  const ts = smoothCentered(thr, Math.max(1, Math.round(0.03 * fs)));
  const punches: ThrottleEvent[] = [];
  let i = 0;
  while (i < n) {
    if (ts[i]! < PUNCH_PCT) {
      i++;
      continue;
    }
    let j = i;
    let peak = 0;
    while (j < n && ts[j]! >= PUNCH_PCT - 5) {
      peak = Math.max(peak, ts[j]!);
      j++;
    }
    const seconds = (j - i) / fs;
    if (seconds >= PUNCH_MIN_S) punches.push({ t: round2(i / fs), seconds: round2(seconds), pct: Math.round(peak) });
    i = j + 1;
  }
  const chops: ThrottleEvent[] = [];
  const maxN = Math.round(CHOP_MAX_S * fs);
  const step = Math.max(1, Math.round(0.005 * fs));
  for (let k = 0; k + 1 < n; k += step) {
    if (ts[k]! < CHOP_FROM_PCT) continue;
    // the fall must start here: the throttle a moment later is clearly lower
    let end = -1;
    for (let m = k; m < Math.min(n, k + maxN); m += step) {
      if (ts[m]! <= CHOP_TO_PCT) {
        end = m;
        break;
      }
    }
    if (end < 0) continue;
    // start of the fall = last sample at or above CHOP_FROM_PCT before `end`
    let s = end;
    while (s > k && ts[s - 1]! < CHOP_FROM_PCT) s--;
    chops.push({ t: round2(s / fs), seconds: round2((end - s) / fs), pct: Math.round(ts[Math.max(0, s - 1)]!) });
    // skip until the throttle is up again
    k = end;
    while (k < n && ts[k]! < CHOP_FROM_PCT) k += step;
  }
  return { punches, chops };
}

const round2 = (v: number) => Math.round(v * 100) / 100;

/** Finds the parts of the tuning flight in a log (thr = throttle 0..100 % or null). */
export function flightSegments(log: LogData, thr: ArrayLike<number> | null): FlightSegments {
  const fs = log.fs;
  const cfg = chirpConfig(log.settings?.raw);
  const chirp = findChirpRuns(log, cfg);
  const { punches, chops } = thr ? throttleEvents(thr, fs) : { punches: [], chops: [] };
  let span: [number, number] | null = null;
  if (thr) {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < thr.length; i += Math.max(1, Math.round(fs / 100))) {
      const v = thr[i]!;
      if (v < 8) continue;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    if (Number.isFinite(lo)) span = [Math.round(lo), Math.round(hi)];
  }
  const missing: FlightPart[] = [];
  if (punches.length < PUNCHES_WANTED) missing.push('punches');
  if (chops.length < CHOPS_WANTED) missing.push('chops');
  const short: FlightSegments['short'] = [];
  AXES.forEach((a, i) => {
    const runs = chirp.filter((r) => r.axis === i);
    if (!runs.some((r) => r.complete)) {
      missing.push(a);
      if (runs.length) short.push(a);
    }
  });
  const timeline: FlightSegments['timeline'] = [
    ...punches.map((p) => ({ kind: 'punch' as const, t0: p.t, t1: round2(p.t + p.seconds) })),
    ...chops.map((c) => ({ kind: 'chop' as const, t0: c.t, t1: round2(c.t + Math.max(0.4, c.seconds)) })),
    ...chirp.map((r) => ({ kind: AXES[r.axis], t0: round2(r.i0 / fs), t1: round2(r.i1 / fs) })),
  ].sort((a, b) => a.t0 - b.t0);
  return { duration: round2(log.duration), punches, chops, chirp, throttleSpan: span, missing, short, timeline };
}

/** Marks every sweep (plus 0.5 s after it: the quad settles) with BAD_CHIRP in an exclusion mask. */
export function maskChirp(mask: Uint8Array, runs: ChirpRun[], fs: number): Uint8Array {
  const tail = Math.round(0.5 * fs);
  for (const r of runs) for (let i = r.i0; i < Math.min(mask.length, r.i1 + tail); i++) mask[i] = mask[i]! | BAD_CHIRP;
  return mask;
}

/** "Current" input of recommendFromChirp from the log header (what the quad flew the test with). */
export function chirpCurrent(s: LogSettings | undefined, saturation?: (number | null)[]): ChirpCurrent {
  const simp = s?.simplified;
  const simplifiedMode = !!simp && (simp.mode === 'rp' || simp.mode === 'rpy');
  const sliders: Record<string, number> = {};
  if (simplifiedMode) {
    sliders['simplified_pi_gain'] = Math.round((simp!.pi ?? 1) * 100);
    sliders['simplified_pitch_pi_gain'] = Math.round((simp!.pitchPi ?? 1) * 100);
  }
  if (s?.pid)
    for (const a of AXES) {
      sliders[`p_${a}`] = s.pid[a][0];
      sliders[`i_${a}`] = s.pid[a][1];
    }
  const ffZero = s?.ff ? s.ff.every((v) => v === 0) : true;
  let dmaxOff = true;
  if (s?.pid && s.dMax) dmaxOff = AXES.every((a, i) => s.dMax![i] === 0 || s.dMax![i]! <= s.pid![a][2]);
  else if (s?.pid && s.dMin) dmaxOff = AXES.every((a, i) => s.dMin![i] === 0 || s.dMin![i]! >= s.pid![a][2]);
  const dAxes = (s?.pid ? AXES.map((a) => s.pid![a][2] > 0) : [true, true, false]) as [boolean, boolean, boolean];
  return { sliders, simplifiedMode, ffZero, dmaxOff, dAxes, ...(saturation ? { saturation } : {}) };
}
