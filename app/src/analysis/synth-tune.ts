/**
 * Synthetic tuning flight in ONE log (demo mode and tests): take-off, ~18 s of cruising at 30-60 % throttle, three
 * punches to full throttle each followed by a chop to idle (the quad falls into its own prop wash: a 35-55 Hz
 * disturbance on roll and pitch), then the CHIRP sweeps of roll, pitch and yaw from a hover, and the landing.
 * Motor noise in the gyro follows the throttle (an RPM line), so the noise-vs-throttle analysis has something to find.
 * debug_mode = CHIRP, so there is no unfiltered gyro (like a real chirp log).
 */
import { parseLogSettings } from './settings';
import { SYNTH_HEADER } from './synth';
import { SYNTH_LOOPS, type SynthLoop } from './synth-chirp';
import type { LogData } from './types';

/** Phases of the synthetic tuning flight [s] (same order as the flight card). */
export const TUNE_FLIGHT = { takeoff: 1.5, warmup: 18, cycles: 3, punch: 1.5, chop: 1.2, recover: 0.8, hold: 2.5, hover: 3, gap: 3 } as const;

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface TuneFlightOptions {
  fs?: number;
  /** Sweep length per axis [s]. */
  seconds?: number;
  loops?: SynthLoop[];
  seed?: number;
  /** Axes swept, in order (default roll, pitch, yaw). */
  axes?: number[];
  /** Punch / chop cycles (default 3). */
  cycles?: number;
  /** Header lines merged over the synthetic header. */
  header?: Record<string, string>;
  /** Scale of the prop-wash disturbance (0 = none, default 1). */
  propwash?: number;
  /** Scale of the motor noise in the gyro (default 1). */
  motorNoise?: number;
}

export function synthTuneFlight(o: TuneFlightOptions = {}): LogData {
  const fs = o.fs ?? 2000;
  const T = o.seconds ?? 20;
  const P = TUNE_FLIGHT;
  const cycles = o.cycles ?? P.cycles;
  const f0 = 0.2;
  const f1 = 600;
  const fMax = Math.min(f1, fs / 2);
  const loops = o.loops ?? SYNTH_LOOPS;
  const axes = o.axes ?? [0, 1, 2];
  const rand = rng(o.seed ?? 7);
  const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
  const amps = [230, 230, 180];
  const cycle = P.punch + P.chop + P.recover + P.hold;
  const tPunch0 = P.takeoff + P.warmup;
  const tChirp0 = tPunch0 + cycles * cycle + P.hover;
  const total = tChirp0 + axes.length * (T + P.gap) + 2;
  const n = Math.round(total * fs);
  const HOVER = 35;

  // throttle [%] and the prop-wash envelope (0..1)
  const thr = new Float32Array(n);
  const wash = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / fs;
    let v: number;
    if (t < P.takeoff) v = 8 + (HOVER - 8) * (t / P.takeoff);
    else if (t < tPunch0) {
      const u = t - P.takeoff;
      v = 45 + 13 * Math.sin((2 * Math.PI * u) / 9) + 4 * Math.sin((2 * Math.PI * u) / 2.3);
    } else if (t < tPunch0 + cycles * cycle) {
      const u = (t - tPunch0) % cycle;
      if (u < 0.12) v = HOVER + (100 - HOVER) * (u / 0.12);
      else if (u < P.punch) v = 100;
      else if (u < P.punch + 0.1) v = 100 - 97 * ((u - P.punch) / 0.1);
      else if (u < P.punch + P.chop) v = 3;
      else if (u < P.punch + P.chop + P.recover) v = 3 + (HOVER + 7) * ((u - P.punch - P.chop) / P.recover);
      else v = HOVER + 10 * Math.max(0, 1 - (u - P.punch - P.chop - P.recover) / 0.5);
      const w0 = P.punch + 0.1;
      const w1 = P.punch + P.chop + P.recover + 0.3;
      if (u >= w0 && u < w1) wash[i] = Math.sin((Math.PI * (u - w0)) / (w1 - w0));
    } else if (t < total - 2) v = HOVER;
    else v = Math.max(5, HOVER - (HOVER - 5) * ((t - (total - 2)) / 1.5));
    thr[i] = v;
  }

  const setpoint = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const gyro = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const dbg = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  dbg[1]!.fill(-1);
  const k = Math.log(fMax / f0);
  for (let i = 0; i < n; i++) {
    const t = i / fs - tChirp0;
    if (t < 0) continue;
    const seg = Math.floor(t / (T + P.gap));
    const tin = t - seg * (T + P.gap);
    if (seg >= axes.length || tin >= T) continue;
    const a = axes[seg]!;
    const f = f0 * Math.exp((k * tin) / T);
    const sinarg = ((2 * Math.PI * f0 * T) / k) * (Math.exp((k * tin) / T) - 1);
    let c = Math.cos(sinarg);
    if (f < 1) c *= f;
    setpoint[a]![i] = amps[a]! * c;
    dbg[0]![i] = Math.round(5000 * (sinarg % (2 * Math.PI)));
    dbg[1]![i] = a;
    dbg[2]![i] = Math.round(f * 10);
    dbg[3]![i] = Math.round(1000 * c);
  }
  // pilot: gentle carving during the warm-up, small hover corrections elsewhere, still sticks in the punches
  for (let a = 0; a < 3; a++) {
    let v = 0;
    for (let i = 0; i < n; i++) {
      const t = i / fs;
      v += (gauss() * 4 - v) * 0.002;
      const carve = t > P.takeoff && t < tPunch0 ? (a === 2 ? 40 : 70) * Math.sin((2 * Math.PI * (t + a * 1.3)) / (3.1 + a)) : 0;
      setpoint[a]![i] = setpoint[a]![i]! + v + carve;
    }
  }
  const pw = o.propwash ?? 1;
  const mn = o.motorNoise ?? 1;
  const delaySamples = Math.round(0.001 * fs);
  const sub = 8;
  const dt = 1 / fs / sub;
  for (let a = 0; a < 3; a++) {
    const L = loops[a]!;
    const tauM = L.motorMs / 1000;
    const lpf = 1 - Math.exp(-2 * Math.PI * 90 * dt);
    const dl = 1 - Math.exp(-2 * Math.PI * 100 * (1 / fs));
    let w = 0;
    let um = 0;
    let yf = 0;
    let integ = 0;
    let prevY = 0;
    let dFilt = 0;
    let phM = 0;
    let phW = rand() * 6.28;
    const hist: number[] = [];
    for (let i = 0; i < n; i++) {
      const r = setpoint[a]![i]!;
      const yMeas = hist.length > delaySamples ? hist[hist.length - 1 - delaySamples]! : 0;
      const e = r - yMeas;
      integ += e / fs;
      const dRaw = (yMeas - prevY) * fs;
      prevY = yMeas;
      dFilt += (dRaw - dFilt) * dl;
      const u = L.kp * e + L.ki * integ - L.kd * dFilt;
      const wf = 45 + 10 * Math.sin(i / fs);
      phW += (2 * Math.PI * wf) / fs;
      const dist = a < 2 && wash[i]! > 0 ? pw * 9000 * wash[i]! * Math.sin(phW) * (0.7 + 0.3 * gauss()) : 0;
      for (let s = 0; s < sub; s++) {
        um += ((u - um) / tauM) * dt;
        w += (um + dist + gauss() * 40) * dt;
        yf += (w - yf) * lpf;
      }
      const th = thr[i]!;
      const fm = 70 + 2.6 * th;
      phM += (2 * Math.PI * fm) / fs;
      const amp = th < 8 ? 0 : mn * (0.25 + 1.1 * (th / 100) ** 2);
      const motorNoise = amp * (Math.sin(phM + a) + 0.45 * Math.sin(2 * phM + 2 * a));
      hist.push(yf + motorNoise + gauss() * 0.35);
      if (hist.length > 64) hist.shift();
      gyro[a]![i] = hist[hist.length - 1]!;
    }
  }
  const header: Record<string, string> = {
    ...SYNTH_HEADER,
    'Firmware revision': 'Betaflight 2026.6.0 (synthetic) STM32F405',
    debug_mode: 'CHIRP',
    'P interval': '4',
    chirp_amplitude_roll: '230',
    chirp_amplitude_pitch: '230',
    chirp_amplitude_yaw: '180',
    chirp_frequency_start_deci_hz: '2',
    chirp_frequency_end_deci_hz: String(Math.round(f1 * 10)),
    chirp_time_seconds: String(T),
    chirp_repeat: '1',
    ff_weight: '0,0,0',
    d_min: '0,0,0',
    ...(o.header ?? {}),
  };
  const settings = parseLogSettings(header);
  const range: [number, number] = settings.motorOutput ?? [158, 2047];
  const throttle = new Float32Array(n);
  const motor = [0, 1, 2, 3].map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    throttle[i] = 1000 + 10 * thr[i]!;
    const base = range[0] + (range[1] - range[0]) * Math.min(1, (thr[i]! / 100) * 0.97 + 0.02);
    for (let m = 0; m < 4; m++) motor[m]![i] = Math.min(range[1], base + gauss() * 6);
  }
  const out: LogData = { fs, rows: n, duration: total, setpoint, gyro, motor, rcFallback: false, throttle, motorRange: range, settings, debug: dbg };
  if (settings.pid) out.headerPid = settings.pid;
  return out;
}

/**
 * The demo quad's tuning flight: roll with a small phase margin (P and I go down), pitch and yaw fine, a little prop
 * wash after the chops, a clean RPM-filtered gyro. Header PIDs = the simulated FC's PIDs (serial/demo.ts), sliders in
 * RP mode, so the result is one coherent story in demo mode.
 */
export const DEMO_TUNE: TuneFlightOptions = {
  propwash: 0.06,
  motorNoise: 0.6,
  loops: [
    { kp: 420, ki: 2400, kd: 3.0, motorMs: 22 },
    { kp: 430, ki: 2200, kd: 3.4, motorMs: 22 },
    { kp: 90, ki: 20, kd: 1.2, motorMs: 20 },
  ],
  header: { simplified_pids_mode: '1', rollPID: '48,82,38', pitchPID: '52,88,42', yawPID: '45,90,3', 'Craft name': '5" Freestyle' },
};
