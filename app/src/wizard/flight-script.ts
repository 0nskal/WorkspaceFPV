/**
 * Autotune PID flow, step 4: the flight-test coach script. Data only: the pilot flies, the app shows big step cards
 * with a countdown and never sends anything to the drone. Texts: atFlow.flight.steps.<id>.title / .body.
 * Another step set (for example a chirp script) is added as another entry of SCRIPTS.
 */

export type StepKind =
  | 'hover'
  | 'roll'
  | 'pitch'
  | 'yaw'
  | 'throttle'
  | 'flips'
  | 'propwash'
  | 'land'
  // chirp script (Betaflight CHIRP mode): one axis per switch activation, roll -> pitch -> yaw
  | 'chirpTakeoff'
  | 'chirpThrottle'
  | 'chirpHover'
  | 'chirpRoll'
  | 'chirpPitch'
  | 'chirpYaw'
  | 'chirpOff'
  | 'chirpLand';

export interface FlightStep {
  id: StepKind;
  /** Suggested duration [s]; 0 = no timer (the pilot presses Next). */
  seconds: number;
  optional?: boolean;
}

export type ScriptId = 'basic' | 'chirp';

/** Seconds the pilot keeps the switch on per axis: the default sweep lasts 20 s (chirp.c), plus a margin at the start. */
export const CHIRP_AXIS_SECONDS = 24;
const chirpSeries = (optional: boolean): FlightStep[] => [
  { id: 'chirpRoll', seconds: CHIRP_AXIS_SECONDS, optional },
  { id: 'chirpOff', seconds: 8, optional },
  { id: 'chirpPitch', seconds: CHIRP_AXIS_SECONDS, optional },
  { id: 'chirpOff', seconds: 8, optional },
  { id: 'chirpYaw', seconds: CHIRP_AXIS_SECONDS, optional },
  { id: 'chirpOff', seconds: 8, optional },
];

export const SCRIPTS: Record<ScriptId, FlightStep[]> = {
  basic: [
    { id: 'hover', seconds: 10 },
    { id: 'roll', seconds: 10 },
    { id: 'pitch', seconds: 10 },
    { id: 'yaw', seconds: 10 },
    { id: 'throttle', seconds: 10 },
    { id: 'flips', seconds: 10, optional: true },
    { id: 'propwash', seconds: 10 },
    { id: 'land', seconds: 0 },
  ],
  // pichim: 2-3 throttle passes, then at least one full roll/pitch/yaw sequence (best twice). The firmware moves to the
  // next axis after every switch-off and starts again at roll after a power cycle, so the order is fixed.
  chirp: [
    { id: 'chirpTakeoff', seconds: 15 },
    { id: 'chirpThrottle', seconds: 15 },
    { id: 'chirpHover', seconds: 10 },
    ...chirpSeries(false),
    ...chirpSeries(true),
    { id: 'chirpLand', seconds: 0 },
  ],
};

/** Seconds of timed maneuvers in a script. */
export const scriptSeconds = (steps: FlightStep[], withOptional = true): number => steps.reduce((s, x) => s + (x.optional && !withOptional ? 0 : x.seconds), 0);

export interface CoachPos {
  /** Index of the current step. */
  index: number;
  /** Seconds left in the current step (0 for untimed steps). */
  left: number;
  /** 0..1 progress of the current step. */
  frac: number;
  /** True when the timed part of the script is over. */
  done: boolean;
}

/** Where the coach is after `elapsed` seconds (steps run back to back; untimed steps stop the clock). */
export function coachAt(steps: FlightStep[], elapsed: number, skipOptional = false): CoachPos {
  let t = Math.max(0, elapsed);
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    if (s.optional && skipOptional) continue;
    if (s.seconds <= 0) return { index: i, left: 0, frac: 0, done: true };
    if (t < s.seconds) return { index: i, left: Math.ceil(s.seconds - t), frac: t / s.seconds, done: false };
    t -= s.seconds;
  }
  return { index: steps.length - 1, left: 0, frac: 1, done: true };
}

/** Elapsed seconds at the start of step `index` (used by Next / Back buttons). */
export function startOf(steps: FlightStep[], index: number, skipOptional = false): number {
  let t = 0;
  for (let i = 0; i < Math.min(index, steps.length); i++) {
    const s = steps[i]!;
    if (s.optional && skipOptional) continue;
    t += s.seconds;
  }
  return t;
}

/** One block of the compact flight plan: a few phases instead of every single card. */
export interface Phase {
  /** atUx.phase.<id>. */
  id: 'takeoff' | 'passes' | 'hover' | 'roll' | 'pitch' | 'yaw' | 'mix' | 'repeat' | 'land';
  /** First and last step index (inclusive) of the phase in the script. */
  from: number;
  to: number;
  /** Timed seconds of the phase. */
  seconds: number;
  optional: boolean;
}

const PHASE_OF: Partial<Record<StepKind, Phase['id']>> = {
  chirpTakeoff: 'takeoff',
  chirpThrottle: 'passes',
  chirpHover: 'passes',
  chirpRoll: 'roll',
  chirpPitch: 'pitch',
  chirpYaw: 'yaw',
  chirpLand: 'land',
  hover: 'hover',
  roll: 'roll',
  pitch: 'pitch',
  yaw: 'yaw',
  throttle: 'mix',
  flips: 'mix',
  propwash: 'mix',
  land: 'land',
};

/**
 * Groups a script into 3-7 phases for the plan strip. A "switch off" pause belongs to the axis before it; the optional
 * second chirp series becomes one "repeat" phase.
 */
export function phasesOf(steps: FlightStep[]): Phase[] {
  const out: Phase[] = [];
  steps.forEach((s, i) => {
    const prev = out[out.length - 1];
    const id: Phase['id'] = s.optional && s.id.startsWith('chirp') ? 'repeat' : s.id === 'chirpOff' ? (prev?.id ?? 'takeoff') : (PHASE_OF[s.id] ?? 'mix');
    if (prev && prev.id === id) {
      prev.to = i;
      prev.seconds += s.seconds;
    } else out.push({ id, from: i, to: i, seconds: s.seconds, optional: !!s.optional });
  });
  return out;
}

/** Index of the phase that holds step `index`. */
export const phaseIndexOf = (phases: Phase[], index: number): number => Math.max(0, phases.findIndex((p) => index >= p.from && index <= p.to));
