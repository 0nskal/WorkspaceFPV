/**
 * Autotune PID flow (screens/autotune.ts): step order and gating, named "before-pid" backups, the restore command
 * list, the undo map of values the flow changed, and the header-vs-FC PID check. Everything except load/save is pure.
 * Flow state and backups live in localStorage (like the settings and the last diff backup), rounds in memory.
 */
import { emptyParts, type Parts, type Pid3 } from './parts';
import { CHIRP_RESTORE_KEYS, type Method } from './prepare';

/** The four steps of the flow: get ready (drone details, safety copy, test settings, switch), fly, load the log, result. */
export const STEPS = ['prepare', 'flight', 'import', 'propose'] as const;
export type StepId = (typeof STEPS)[number];

export interface WizardState {
  v: 1;
  /** False = the start screen is showing (nothing begun yet, or the user went back to it). */
  started: boolean;
  step: StepId;
  /** Furthest step reached (the stepper lets the user jump back to any step up to it). */
  reached: StepId;
  parts: Parts;
  /** Name of the backup made automatically in step 1 (must exist before the flight). */
  backup: string | null;
  /** Safety checklist items ticked before the flight. */
  ticks: Ticks;
  /** Checklist items fixed through applyCommands (the FC may confirm them only after the reboot / re-read). */
  fixed: string[];
  /** Values before the wizard changed them (CLI key -> old value), for the restore. The first recorded value wins. */
  undo: Record<string, string>;
  beep: boolean;
  /** Test method chosen at the start: the firmware's CHIRP sweep (recommended) or stick moves. */
  method: Method;
  /** Expert mode: the stepper is folded to one line. */
  folded: boolean;
}

export interface Ticks {
  battery: boolean;
  space: boolean;
  /** Chirp: the CHIRP switch is off before arming. */
  switchOff: boolean;
  /** Chirp: ready to disarm at any moment. */
  disarm: boolean;
}
export const emptyTicks = (): Ticks => ({ battery: false, space: false, switchOff: false, disarm: false });

/** Every item the method needs is ticked (chirp has two more than the stick moves). */
export const ticksDone = (t: Ticks, method: Method): boolean => t.battery && t.space && (method !== 'chirp' || (t.switchOff && t.disarm));

export const initialState = (): WizardState => ({ v: 1, started: false, step: 'prepare', reached: 'prepare', parts: emptyParts(), backup: null, ticks: emptyTicks(), fixed: [], undo: {}, beep: false, method: 'chirp', folded: false });

export const stepIndex = (s: StepId): number => STEPS.indexOf(s);

export interface GateInput {
  backup: string | null;
  armed: boolean;
  ticks: Ticks;
  hasLog: boolean;
  /** Chirp method without a switch assigned to CHIRP yet. */
  needSwitch?: boolean;
}

/** Why a step cannot be entered yet (null = it can). */
export type Block = 'needBackup' | 'armed' | 'needTicks' | 'needLog' | 'needSwitch';

/** Why the flight timer cannot start yet (the safety checklist sits on the flight step, it does not gate the step). */
export const startBlock = (t: Ticks, method: Method): Block | null => (ticksDone(t, method) ? null : 'needTicks');

/**
 * Gates: the flight needs the safety copy and (chirp) a switch for CHIRP; the result needs a log. Loading and
 * analysing a log is always allowed (offline, writes nothing): a pilot with a log from yesterday can go straight to it.
 * Writes to the FC (test settings, applying a result) have their own checks (disarmed, confirmation) in the screen.
 */
export function blockFor(step: StepId, g: GateInput): Block | null {
  if (step === 'flight' && !g.backup) return 'needBackup';
  if (step === 'flight' && g.needSwitch) return 'needSwitch';
  if (step === 'propose' && !g.hasLog) return 'needLog';
  return null;
}

/** Steps the stepper may jump to: any unblocked one in Expert mode; in Basic mode the steps reached so far plus the log step. */
export function canJump(s: WizardState, to: StepId, g: GateInput, expert: boolean): boolean {
  if (blockFor(to, g)) return false;
  return expert || to === 'import' || stepIndex(to) <= stepIndex(s.reached);
}

/** Moves to `to` when allowed; returns the new state (unchanged when blocked). */
export function go(s: WizardState, to: StepId, g: GateInput): WizardState {
  if (blockFor(to, g)) return s;
  const reached = stepIndex(to) > stepIndex(s.reached) ? to : s.reached;
  return { ...s, step: to, reached };
}

/** before-pid-YYYY-MM-DD-HHmm (local time). */
export function backupName(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `before-pid-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** "set p_roll = 48" -> { key: 'p_roll', value: '48' }. */
export function parseSet(cmd: string): { key: string; value: string } | null {
  const m = /^\s*set\s+([a-z0-9_]+)\s*=\s*(.*?)\s*$/i.exec(cmd);
  return m ? { key: m[1]!.toLowerCase(), value: m[2]! } : null;
}

/** Records the old value of every `set` command (only keys not recorded yet, so the restore goes back to the start). */
export function recordUndo(undo: Record<string, string>, commands: string[], old: Record<string, string>): Record<string, string> {
  const next = { ...undo };
  for (const c of commands) {
    const s = parseSet(c);
    if (s && !(s.key in next) && old[s.key] !== undefined) next[s.key] = old[s.key]!;
  }
  return next;
}

/**
 * Commands that bring the FC back to the backup: the `set` lines of the diff (with its `profile` / `rateprofile`
 * switches, so PIDs land in the right profile) plus the recorded old values of keys the diff does not list
 * (a key missing from `diff all` was at its default before the wizard changed it).
 * Lines the app refuses (defaults, save, ...) and board identity lines are left out.
 */
export function restoreCommands(diff: string, undo: Record<string, string>): string[] {
  const out: string[] = [];
  const keys = new Set<string>();
  for (const raw of diff.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const s = parseSet(line);
    if (s) {
      out.push(`set ${s.key} = ${s.value}`);
      keys.add(s.key);
    } else if (/^(profile|rateprofile)\s+\d+$/i.test(line)) out.push(line.toLowerCase());
  }
  for (const [k, v] of Object.entries(undo)) if (!keys.has(k)) out.push(`set ${k} = ${v}`);
  return out;
}

/** Axes whose P/I/D in the log header differ from the FC's current PIDs. */
export function pidMismatch(header: Pid3 | null | undefined, fc: Pid3 | null | undefined): Array<'roll' | 'pitch' | 'yaw'> {
  if (!header || !fc) return [];
  return (['roll', 'pitch', 'yaw'] as const).filter((a) => header[a].some((v, i) => v !== fc[a][i]));
}

/** Old values for the PID keys of the FC (for recordUndo before applying a proposal). */
export function pidOld(fc: Pid3 | null | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!fc) return out;
  for (const a of ['roll', 'pitch', 'yaw'] as const) {
    out[`p_${a}`] = String(fc[a][0]);
    out[`i_${a}`] = String(fc[a][1]);
    out[`d_${a}`] = String(fc[a][2]);
  }
  return out;
}

/**
 * The result step's one-click action: the accepted change followed by putting the test settings (debug mode, FF, D-Max)
 * back. The restore lines come last on purpose: a slider apply recalculates the PIDs and would otherwise undo them.
 */
export function applyAndRestore(changes: string[], undo: Record<string, string>): { commands: string[]; restore: string[] } {
  // A slider apply rebuilds FF and D-Max from the sliders, so restoring their raw pre-test values afterwards would
  // overwrite a proposed FF/D-Max change. Then only the keys the sliders do not own (debug mode) are restored.
  const sliderApply = changes.some((c) => c.trim() === 'simplified_tuning apply');
  const keys = sliderApply ? CHIRP_RESTORE_KEYS.filter((k) => !/^(f|d_max)_(roll|pitch|yaw)$/.test(k)) : CHIRP_RESTORE_KEYS;
  const restore = keys.filter((k) => undo[k] !== undefined).map((k) => `set ${k} = ${undo[k]}`);
  return { commands: [...changes.filter((c) => !restore.includes(c)), ...restore], restore };
}

/** The undo map without the chirp test keys (they are back at their old values). */
export function withoutChirpKeys(undo: Record<string, string>): Record<string, string> {
  const next = { ...undo };
  for (const k of CHIRP_RESTORE_KEYS) delete next[k];
  return next;
}

/* ---------------- rounds ---------------- */

/** Change of a metric between two iterations: 'better' | 'worse' | 'same' (overshoot and times: lower is better). */
export function trend(prev: number | null, cur: number | null, tol = 1): 'better' | 'worse' | 'same' | null {
  if (prev === null || cur === null) return null;
  if (Math.abs(cur - prev) <= tol) return 'same';
  return cur < prev ? 'better' : 'worse';
}

/* ---------------- persistence ---------------- */

const KEY = 'workspacefpv.autotune.v1';
/** Key of the former separate "Auto-tune wizard" tab; read once and moved to KEY. */
const OLD_KEY = 'workspacefpv.pidWizard.v1';
const BACKUPS_KEY = 'workspacefpv.pidBackups.v1';
/** Named backups kept in localStorage (each is a full diff all; the files are downloaded too). */
export const MAX_BACKUPS = 5;

/** Parses a stored state; anything unknown or broken falls back to the defaults field by field. */
export function parseState(raw: string | null): WizardState {
  const base = initialState();
  if (!raw) return base;
  try {
    const s = JSON.parse(raw) as Partial<WizardState>;
    if (!s || typeof s !== 'object' || s.v !== 1) return base;
    // the first version had six steps: drone details, backup and test settings are one step now
    const fold = (x: unknown): StepId | null => (x === 'parts' || x === 'backup' ? 'prepare' : (STEPS as readonly string[]).includes(x as string) ? (x as StepId) : null);
    const step = fold(s.step) ?? base.step;
    const reached = fold(s.reached) ?? step;
    return {
      ...base,
      ...s,
      started: typeof s.started === 'boolean' ? s.started : !!s.backup || (s.step !== undefined && (s.step as string) !== 'parts'),
      step,
      reached,
      parts: { ...base.parts, ...(s.parts ?? {}) },
      ticks: { ...base.ticks, ...(s.ticks ?? {}) },
      fixed: Array.isArray(s.fixed) ? s.fixed.filter((x) => typeof x === 'string') : [],
      undo: s.undo && typeof s.undo === 'object' ? s.undo : {},
      method: s.method === 'sticks' ? 'sticks' : 'chirp',
      folded: !!s.folded,
    };
  } catch {
    return base;
  }
}

export function loadState(): WizardState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return parseState(raw);
    // migrate the former wizard tab's state once (same shape, v1)
    const old = localStorage.getItem(OLD_KEY);
    if (!old) return initialState();
    const s = parseState(old);
    localStorage.setItem(KEY, JSON.stringify(s));
    localStorage.removeItem(OLD_KEY);
    return s;
  } catch {
    return initialState();
  }
}

export function saveState(s: WizardState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* no storage: the wizard keeps working in memory */
  }
}

export interface NamedBackup {
  name: string;
  at: number;
  text: string;
}

export function loadBackups(): NamedBackup[] {
  try {
    const raw = localStorage.getItem(BACKUPS_KEY);
    const list = raw ? (JSON.parse(raw) as NamedBackup[]) : [];
    return Array.isArray(list) ? list.filter((b) => b && typeof b.name === 'string' && typeof b.text === 'string') : [];
  } catch {
    return [];
  }
}

/** Adds a backup (newest first, at most MAX_BACKUPS; a backup with the same name is replaced). */
export function addBackup(list: NamedBackup[], b: NamedBackup): NamedBackup[] {
  return [b, ...list.filter((x) => x.name !== b.name)].slice(0, MAX_BACKUPS);
}

export function saveBackups(list: NamedBackup[]): boolean {
  try {
    localStorage.setItem(BACKUPS_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}
