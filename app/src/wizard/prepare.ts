/**
 * Autotune PID flow, step 3: the pre-flight checklist built from what the FC reported. Pure logic.
 * Fixes are plain Betaflight CLI commands; the screen sends them only through ctx.applyCommands (confirmation,
 * diff-all backup, save) after the user presses a button.
 */
import type { FcFacts } from './parts';

export type CheckId = 'armed' | 'bbDevice' | 'bbRate' | 'debug' | 'debugChirp' | 'chirpFf' | 'chirpDmax' | 'fields' | 'rpm' | 'flash' | 'sliders' | 'battery' | 'space';

/** Test method: stick moves (analysed from step responses) or the firmware's CHIRP sweep. */
export type Method = 'sticks' | 'chirp';
export type CheckStatus = 'ok' | 'fix' | 'warn' | 'info' | 'block' | 'manual';

export interface Check {
  id: CheckId;
  status: CheckStatus;
  /** CLI commands that fix it (status 'fix'). */
  fix?: string[];
  /** Values before the fix, for the restore step (key -> old value). */
  old?: Record<string, string>;
  params?: Record<string, string | number>;
}

/** Logging rate the wizard aims for (Hz). */
export const BB_TARGET_HZ = 2000;
export const BB_MIN_HZ = 1600;

/** blackbox_disable_* fields the analysis needs: bit in the MSP mask (FLIGHT_LOG_FIELD_SELECT_*) and CLI name. */
export const NEEDED_FIELDS: Array<[bit: number, cli: string]> = [
  [1, 'blackbox_disable_rc'],
  [2, 'blackbox_disable_setpoint'],
  [7, 'blackbox_disable_gyro'],
  [10, 'blackbox_disable_motors'],
];

/** Smallest logging divider (highest index) that still logs at >= BB_TARGET_HZ; 0 when the loop itself is slower. */
export function bestSampleRate(pidLoopHz: number): number {
  let best = 0;
  for (let i = 0; i <= 4; i++) if (pidLoopHz / 2 ** i >= BB_TARGET_HZ - 1) best = i;
  return best;
}

export const sampleRateCli = (idx: number) => `1/${2 ** idx}`;

/** Extra fields the chirp analysis needs on top of the stick path: debug (axis / phase of the sweep) and unfiltered gyro. */
const CHIRP_FIELDS: Array<[bit: number, cli: string]> = [
  [9, 'blackbox_disable_debug'],
  [13, 'blackbox_disable_gyrounfilt'],
];
const AXES = ['roll', 'pitch', 'yaw'] as const;

export function prepareChecks(f: FcFacts, method: Method = 'sticks'): Check[] {
  const out: Check[] = [];
  out.push({ id: 'armed', status: f.armed ? 'block' : 'ok' });

  if (f.bbDevice === null) out.push({ id: 'bbDevice', status: f.connected ? 'warn' : 'info' });
  else if (f.bbDevice === 0) {
    const dev = f.flash?.supported ? 'SPIFLASH' : f.sdSupported ? 'SDCARD' : null;
    out.push(dev ? { id: 'bbDevice', status: 'fix', fix: [`set blackbox_device = ${dev}`], old: { blackbox_device: 'NONE' }, params: { dev } } : { id: 'bbDevice', status: 'warn' });
  } else out.push({ id: 'bbDevice', status: 'ok', params: { dev: ['', 'SPIFLASH', 'SDCARD', 'SERIAL'][f.bbDevice] ?? String(f.bbDevice) } });

  if (f.pidLoopHz && f.bbSampleRate !== null) {
    const hz = f.pidLoopHz / 2 ** f.bbSampleRate;
    const best = bestSampleRate(f.pidLoopHz);
    if (hz >= BB_MIN_HZ) out.push({ id: 'bbRate', status: 'ok', params: { hz: Math.round(hz) } });
    else if (best < f.bbSampleRate) out.push({ id: 'bbRate', status: 'fix', fix: [`set blackbox_sample_rate = ${sampleRateCli(best)}`], old: { blackbox_sample_rate: sampleRateCli(f.bbSampleRate) }, params: { hz: Math.round(hz), to: Math.round(f.pidLoopHz / 2 ** best) } });
    else out.push({ id: 'bbRate', status: 'warn', params: { hz: Math.round(hz) } });
  } else out.push({ id: 'bbRate', status: 'info', params: { hz: '?' } });

  if (method === 'chirp') out.push(chirpDebugCheck(f));
  else if (f.debugName === 'GYRO_SCALED') out.push({ id: 'debug', status: 'ok' });
  else if (f.connected) {
    const c: Check = { id: 'debug', status: 'fix', fix: ['set debug_mode = GYRO_SCALED'], params: { cur: f.debugName ?? (f.debugIndex !== null ? `#${f.debugIndex}` : '?') } };
    if (f.debugName) c.old = { debug_mode: f.debugName };
    out.push(c);
  } else out.push({ id: 'debug', status: 'info', params: { cur: '?' } });

  if (f.bbDisabledMask === null || f.api < 45) out.push({ id: 'fields', status: 'info' });
  else {
    const off = (method === 'chirp' ? [...NEEDED_FIELDS, ...CHIRP_FIELDS] : NEEDED_FIELDS).filter(([bit]) => ((f.bbDisabledMask! >>> bit) & 1) === 1);
    if (!off.length) out.push({ id: 'fields', status: 'ok' });
    else
      out.push({
        id: 'fields',
        status: 'fix',
        fix: off.map(([, cli]) => `set ${cli} = OFF`),
        old: Object.fromEntries(off.map(([, cli]) => [cli, 'ON'])),
        params: { list: off.map(([, cli]) => cli.replace('blackbox_disable_', '')).join(', ') },
      });
  }

  if (f.bidir === null) out.push({ id: 'rpm', status: 'info' });
  else if (!f.bidir || f.rpmHarmonics === 0) out.push({ id: 'rpm', status: 'warn' });
  else out.push({ id: 'rpm', status: 'ok', params: { h: f.rpmHarmonics ?? '?' } });

  if (f.flash?.supported && f.flash.total > 0) {
    const pct = Math.round((f.flash.used / f.flash.total) * 100);
    out.push({ id: 'flash', status: pct > 50 ? 'warn' : 'ok', params: { pct } });
  } else out.push({ id: 'flash', status: 'info', params: { pct: '?' } });

  if (method === 'chirp') out.push(chirpFfCheck(f), chirpDmaxCheck(f));
  out.push({ id: 'sliders', status: 'info' });
  out.push({ id: 'battery', status: 'manual' });
  out.push({ id: 'space', status: 'manual' });
  return out;
}

/** All fix commands of a checklist (for "Fix all"), without duplicates. */
export function allFixes(checks: Check[], skip: ReadonlySet<CheckId> = new Set()): { commands: string[]; old: Record<string, string> } {
  const commands: string[] = [];
  const old: Record<string, string> = {};
  for (const c of checks) {
    if (c.status !== 'fix' || !c.fix || skip.has(c.id)) continue;
    for (const cmd of c.fix) if (!commands.includes(cmd)) commands.push(cmd);
    Object.assign(old, c.old ?? {});
  }
  return { commands, old };
}

/**
 * debug_mode must be CHIRP: it logs the sweep's phase, axis and frequency. Firmware that reports the debug index
 * without a known name cannot be verified, so the fix stays offered (setting it again is harmless). The old value
 * falls back to NONE when the name is unknown (a debug mode only adds log columns, it does not change flying).
 */
function chirpDebugCheck(f: FcFacts): Check {
  if (f.debugName === 'CHIRP') return { id: 'debugChirp', status: 'ok' };
  if (!f.connected) return { id: 'debugChirp', status: 'info', params: { cur: '?' } };
  const cur = f.debugName ?? (f.debugIndex !== null ? `#${f.debugIndex}` : '?');
  return { id: 'debugChirp', status: 'fix', fix: ['set debug_mode = CHIRP'], old: { debug_mode: f.debugName ?? 'NONE' }, params: { cur } };
}

/** Feedforward off for the test: with FF on the setpoint leaks into the measured loop and the result is wrong. */
function chirpFfCheck(f: FcFacts): Check {
  const ff = f.ff;
  if (!ff) return { id: 'chirpFf', status: f.connected ? 'warn' : 'info' };
  if (ff.every((v) => v === 0)) return { id: 'chirpFf', status: 'ok' };
  return {
    id: 'chirpFf',
    status: 'fix',
    fix: AXES.map((a) => `set f_${a} = 0`),
    old: Object.fromEntries(AXES.map((a, i) => [`f_${a}`, String(ff[i])])),
    params: { cur: ff.join('/') },
  };
}

/** D-Max off for the test (upper D = D). Per axis: 0 or equal to D already means off. */
function chirpDmaxCheck(f: FcFacts): Check {
  const pid = f.pid;
  const dMax = f.dMax;
  if (!dMax || !pid) return { id: 'chirpDmax', status: f.connected ? 'warn' : 'info' };
  const on = AXES.map((a, i) => ({ a, d: pid[a][2], m: dMax[i]! })).filter((x) => x.m !== 0 && x.m !== x.d);
  if (!on.length) return { id: 'chirpDmax', status: 'ok' };
  return {
    id: 'chirpDmax',
    status: 'fix',
    fix: on.map((x) => `set d_max_${x.a} = ${x.d}`),
    old: Object.fromEntries(on.map((x) => [`d_max_${x.a}`, String(x.m)])),
    params: { cur: on.map((x) => `${x.m}`).join('/') },
  };
}

/** Keys the chirp preparation changes; the restore step puts them back from the recorded old values. */
export const CHIRP_RESTORE_KEYS = ['debug_mode', 'f_roll', 'f_pitch', 'f_yaw', 'd_max_roll', 'd_max_pitch', 'd_max_yaw'] as const;

/** "set key = old" lines for the chirp keys the wizard changed (undo map of the wizard state); empty = nothing to restore. */
export function chirpRestoreCommands(undo: Record<string, string>): string[] {
  return CHIRP_RESTORE_KEYS.filter((k) => undo[k] !== undefined).map((k) => `set ${k} = ${undo[k]}`);
}
