/**
 * Autotune PID, the flight card: what to fly, in four blocks the pilot reads once before take-off. Data only: the app
 * does not count time during the flight (the pilot looks into the goggles, the CHIRP sweep ends by itself) and never
 * sends anything to the drone. Texts: atUx.fly.block.<id>.*.
 */
import type { FlightPart } from '../analysis/tune-flight';
import type { Method } from './prepare';

export type BlockId = 'warmup' | 'throttle' | 'chirp' | 'sticks' | 'land';

/** Blocks A-D of the card per test method. */
export const CARD: Record<Method, BlockId[]> = {
  chirp: ['warmup', 'throttle', 'chirp', 'land'],
  sticks: ['warmup', 'throttle', 'sticks', 'land'],
};

/** Rough time of each block in the air [s] (the CHIRP sweep is 20 s per axis by default, plus a few seconds per switch). */
export const BLOCK_SECONDS: Record<BlockId, number> = { warmup: 20, throttle: 30, chirp: 72, sticks: 60, land: 10 };

/** The order the firmware sweeps the axes in: one axis per switch-on, back to roll after a power cycle. */
export const CHIRP_ORDER = ['roll', 'pitch', 'yaw'] as const;

/** Minutes in the air for a method (rounded up). */
export const flyMinutes = (m: Method): number => Math.max(1, Math.ceil(CARD[m].reduce((s, b) => s + BLOCK_SECONDS[b], 0) / 60));

/**
 * What the next flight should redo after a log with missing parts: only those parts. For a missing yaw sweep alone the
 * card explains how to skip roll and pitch (switch-on / off twice), because the firmware always starts at roll.
 */
export function redoPlan(missing: FlightPart[]): { parts: FlightPart[]; yawOnly: boolean } {
  const axes = missing.filter((p) => p === 'roll' || p === 'pitch' || p === 'yaw');
  return { parts: missing, yawOnly: axes.length === 1 && axes[0] === 'yaw' };
}
