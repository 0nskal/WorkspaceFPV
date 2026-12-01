/**
 * Autotune PID, chirp path: pure logic for the switch binding. No DOM, no i18n, nothing is sent here.
 * The screen listens to MSP_RC, calls detectAuxChange(), shows the proposal and writes it with MSP_SET_MODE_RANGE
 * only after a click (screens/autotune.ts). Facts: Betaflight 2026.6 chirp.c, "pichim" procedure (research notes).
 */
import { emptyRange, isEmptyRange, MODE_SLOTS, STEP_COUNT, STEP_MIN_US, STEP_US, type ModeRange } from '../bf/modes';

/** The firmware lists the mode as "CHIRP" in MSP_BOXNAMES when it is built with the CHIRP option (2025.12+). */
export const CHIRP_BOX_NAME = 'CHIRP';
/** Permanent id of ARM in MSP_BOXIDS. */
export const ARM_BOX_ID = 0;
/** A switch counts as moved when its channel changes by more than this many microseconds. */
export const SWITCH_MOVE_US = 300;
/** The saved range reaches this far on both sides of the detected position. */
export const RANGE_MARGIN_US = 100;

export interface BoxRef {
  id: number;
  name: string;
}

const norm = (s: string) => s.toUpperCase().replace(/[\s_]+/g, ' ').trim();

/** Id of the CHIRP box, or null when the firmware does not have the mode. */
export function chirpBoxId(boxes: BoxRef[]): number | null {
  return boxes.find((b) => norm(b.name) === CHIRP_BOX_NAME)?.id ?? null;
}

export interface AuxChange {
  /** 0 = AUX1 = RC channel 5. */
  aux: number;
  fromUs: number;
  toUs: number;
}

/**
 * The AUX channel that moved the most (more than SWITCH_MOVE_US) between two MSP_RC samples, or null.
 * Channels 1-4 are sticks and are ignored. Link-quality / RSSI channels jitter by far less than the threshold.
 */
export function detectAuxChange(base: number[], now: number[], thresholdUs = SWITCH_MOVE_US): AuxChange | null {
  let best: AuxChange | null = null;
  const n = Math.min(base.length, now.length);
  for (let ch = 4; ch < n; ch++) {
    const a = base[ch]!;
    const b = now[ch]!;
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 800 || b < 800) continue;
    if (Math.abs(b - a) <= thresholdUs) continue;
    if (!best || Math.abs(b - a) > Math.abs(best.toUs - best.fromUs)) best = { aux: ch - 4, fromUs: a, toUs: b };
  }
  return best;
}

/** Range (in 25 us steps, firmware rule [start, end)) that contains `us` with a margin on both sides, clamped to 900-2100 us. */
export function rangeAround(us: number, marginUs = RANGE_MARGIN_US): { start: number; end: number } {
  const lo = Math.max(STEP_MIN_US, us - marginUs);
  const hi = Math.min(STEP_MIN_US + STEP_US * STEP_COUNT, us + marginUs);
  const start = Math.min(STEP_COUNT - 1, Math.floor((lo - STEP_MIN_US) / STEP_US));
  const end = Math.min(STEP_COUNT, Math.max(start + 1, Math.ceil((hi - STEP_MIN_US) / STEP_US)));
  return { start, end };
}

export type BindRefusal = 'armed' | 'noChirp' | 'armConflict' | 'noSlot';

export interface BindPlan {
  /** Ranges to write (the new CHIRP range first, then empty ranges for older CHIRP slots). */
  writes: ModeRange[];
  range: ModeRange;
  /** The CHIRP range that was there before (null = first assignment). */
  replaced: ModeRange | null;
}

/** Whether the AUX channel already drives ARM (any ARM range on it): one switch must not do both. */
export const auxDrivesArm = (ranges: ModeRange[], aux: number): boolean => ranges.some((r) => !isEmptyRange(r) && r.id === ARM_BOX_ID && r.aux === aux);

/**
 * Builds the write for "CHIRP on this switch position". Refuses while armed, without a CHIRP box, when the AUX
 * channel is used for ARM, or when all 20 slots are taken. An existing CHIRP assignment is replaced (its first slot
 * is reused, extra CHIRP slots are cleared) so the pilot ends up with exactly one switch for CHIRP.
 */
export function planChirpBinding(ranges: ModeRange[], boxId: number | null, change: AuxChange, armed: boolean): { ok: true; plan: BindPlan } | { ok: false; reason: BindRefusal } {
  if (armed) return { ok: false, reason: 'armed' };
  if (boxId === null) return { ok: false, reason: 'noChirp' };
  if (auxDrivesArm(ranges, change.aux)) return { ok: false, reason: 'armConflict' };
  const mine = ranges.filter((r) => !isEmptyRange(r) && r.id === boxId);
  const free = ranges.find((r) => isEmptyRange(r) && r.slot < MODE_SLOTS);
  const slot = mine[0]?.slot ?? free?.slot;
  if (slot === undefined) return { ok: false, reason: 'noSlot' };
  const { start, end } = rangeAround(change.toUs);
  const range: ModeRange = { slot, id: boxId, aux: change.aux, start, end, logic: 0, linkedTo: 0 };
  return { ok: true, plan: { range, replaced: mine[0] ?? null, writes: [range, ...mine.slice(1).map((r) => emptyRange(r.slot))] } };
}

/** The CHIRP ranges currently set (empty list = not assigned). */
export const chirpRanges = (ranges: ModeRange[], boxId: number | null): ModeRange[] => (boxId === null ? [] : ranges.filter((r) => !isEmptyRange(r) && r.id === boxId));
