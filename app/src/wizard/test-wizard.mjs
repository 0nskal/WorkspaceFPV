// Autotune PID flow logic (state machine, backups/restore, checklist, flight script, parts, header PIDs): npm test
import assert from 'node:assert/strict';
import { STEPS, initialState, blockFor, canJump, go, backupName, parseSet, parseState, recordUndo, restoreCommands, pidMismatch, pidOld, addBackup, MAX_BACKUPS, trend, startBlock, ticksDone, emptyTicks, applyAndRestore, withoutChirpKeys } from './state.ts';
import { phasesOf, phaseIndexOf } from './flight-script.ts';
import { axisVerdict, axesCovered, planRows, isChirpLog } from './chirp-result.ts';
import { prepareChecks, allFixes, bestSampleRate, NEEDED_FIELDS, chirpRestoreCommands } from './prepare.ts';
import { SCRIPTS, coachAt, startOf, scriptSeconds } from './flight-script.ts';
import { emptyFacts, emptyParts, mergeDetected, missingParts, ruleProfile, typicalBuild, aiFacts } from './parts.ts';
import { headerPid, motorRange, parseHeader } from '../bf/bbl.ts';
import { chirpBoxId, chirpRanges, detectAuxChange, planChirpBinding, rangeAround } from './chirp.ts';
import { emptyRange, encodeSetModeRange, rangeContains } from '../bf/modes.ts';

let fails = 0;
function check(name, ok, info = '') {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${info}`);
  if (!ok) fails++;
}

// 1. Four steps: the flight needs the safety copy, the result needs a log; the checklist only gates the timer
{
  const g = { backup: null, armed: false, ticks: emptyTicks(), hasLog: false };
  check('steps order', STEPS.join() === 'prepare,flight,import,propose');
  check('starts on the start screen', initialState().started === false && initialState().step === 'prepare');
  check('prepare is always open', blockFor('prepare', g) === null && blockFor('prepare', { ...g, armed: true }) === null);
  check('flight needs the backup', blockFor('flight', g) === 'needBackup');
  const g2 = { ...g, backup: 'before-pid-x' };
  check('flight open with backup', blockFor('flight', g2) === null);
  check('flight needs the chirp switch', blockFor('flight', { ...g2, needSwitch: true }) === 'needSwitch');
  check('import open', blockFor('import', g2) === null);
  check('propose needs log', blockFor('propose', g2) === 'needLog' && blockFor('propose', { ...g2, hasLog: true }) === null);
  const s0 = initialState();
  check('go blocked keeps state', go(s0, 'flight', g) === s0);
  const s1 = go(s0, 'flight', g2);
  check('go moves + reached', s1.step === 'flight' && s1.reached === 'flight');
  const s2 = go(s1, 'prepare', g2);
  check('going back keeps reached', s2.step === 'prepare' && s2.reached === 'flight');
  // checklist: chirp needs four ticks, stick moves two
  const two = { ...emptyTicks(), battery: true, space: true };
  check('stick moves: two ticks start the timer', startBlock(two, 'sticks') === null && startBlock(emptyTicks(), 'sticks') === 'needTicks');
  check('chirp: four ticks start the timer', startBlock(two, 'chirp') === 'needTicks' && startBlock({ ...two, switchOff: true, disarm: true }, 'chirp') === null && ticksDone({ ...two, switchOff: true }, 'chirp') === false);
}

// 1b. Flight plan strip: a handful of phases instead of 16 cards
{
  const ph = phasesOf(SCRIPTS.chirp);
  check('chirp plan phases', ph.map((p) => p.id).join() === 'takeoff,passes,roll,pitch,yaw,repeat,land', ph.map((p) => p.id).join());
  check('phase seconds add up', ph.reduce((s, p) => s + p.seconds, 0) === scriptSeconds(SCRIPTS.chirp));
  check('phase of a step', phaseIndexOf(ph, 0) === 0 && phaseIndexOf(ph, ph[2].from) === 2 && phaseIndexOf(ph, SCRIPTS.chirp.length - 1) === ph.length - 1);
  check('the optional series is one optional phase', ph.find((p) => p.id === 'repeat').optional === true);
  const st = phasesOf(SCRIPTS.basic);
  check('stick plan phases', st.map((p) => p.id).join() === 'hover,roll,pitch,yaw,mix,land', st.map((p) => p.id).join());
}

// 1c. Result of a chirp flight: verdicts per axis, was -> will be, apply + restore in one write
{
  const ax = (o) => ({ axis: 0, rating: 'good', sMaxDb: 3, sMaxHz: 20, crossoverHz: 30, phaseMarginDeg: 58.4, tPeakDb: 0.5, tPeakHz: 10, coherence: 0.95, ...o });
  check('good axis', axisVerdict('roll', ax({})).level === 'good' && axisVerdict('roll', ax({})).params.pm === 58);
  check('missing axis', axisVerdict('yaw', null).level === 'missing');
  check('hump above the crossover = D / delay', axisVerdict('roll', ax({ rating: 'bad', sMaxDb: 9, sMaxHz: 60 })).code === 'sensHigh');
  check('hump below the crossover = P vs D', axisVerdict('roll', ax({ rating: 'fair', sMaxDb: 7, sMaxHz: 15 })).code === 'sensLow');
  check('low margin', axisVerdict('pitch', ax({ rating: 'fair', phaseMarginDeg: 40 })).code === 'lowPm');
  check('noisy measurement is flagged', axisVerdict('roll', ax({ coherence: 0.5 })).noisy === true);
  const res = { chirp: { axes: [ax({}), null, ax({})] } };
  const cov = axesCovered(res);
  check('axes covered', cov.have.join() === 'roll,yaw' && cov.missing.join() === 'pitch');
  check('chirp log is the main result', isChirpLog({ chirp: {}, chirpSession: 1, session: 1, steps: [] }) && !isChirpLog({ chirp: {}, chirpSession: 1, session: 0, steps: [{ best: {} }] }) && !isChirpLog({ chirp: null, chirpSession: null, session: 0, steps: [] }));
  const rows = planRows({ pids: { sliders: [{ cli: 'simplified_d_gain', from: 1, to: 1.05 }], axes: [{ axis: 'roll', current: { p: 48, i: 80, d: 40 } }] }, filters: { sliders: [] } }, { commands: ['set simplified_d_gain = 105', 'set p_roll = 45', 'simplified_tuning apply'] });
  check('was -> will rows', rows.length === 2 && rows[0].kind === 'slider' && rows[0].from === 1 && rows[0].to === 1.05 && rows[1].term === 'P' && rows[1].from === 48 && rows[1].to === 45, JSON.stringify(rows));
  const undo = { debug_mode: 'NONE', f_roll: '120', d_max_roll: '40', p_roll: '48' };
  const both = applyAndRestore(['set simplified_d_gain = 105', 'simplified_tuning apply'], undo);
  check('apply + restore with sliders: sliders rebuild FF/D-Max, only debug mode restored', both.commands.join('|') === 'set simplified_d_gain = 105|simplified_tuning apply|set debug_mode = NONE' && both.restore.length === 1, both.commands.join('|'));
  const raw = applyAndRestore(['set p_roll = 45'], undo);
  check('apply + restore with raw CLI: change first, all test keys restored last', raw.commands.join('|') === 'set p_roll = 45|set debug_mode = NONE|set f_roll = 120|set d_max_roll = 40' && raw.restore.length === 3, raw.commands.join('|'));
  check('restore only when nothing changes', applyAndRestore([], undo).commands.length === 3 && applyAndRestore([], {}).commands.length === 0);
  check('restore keys leave the undo map, PIDs stay', JSON.stringify(withoutChirpKeys(undo)) === '{"p_roll":"48"}');
}

// 2. Backup name, set parsing, undo and restore
{
  check('backup name', backupName(new Date(2026, 10, 7, 9, 5)) === 'before-pid-2026-11-07-0905', backupName(new Date(2026, 10, 7, 9, 5)));
  check('parseSet', JSON.stringify(parseSet('set P_roll = 48')) === '{"key":"p_roll","value":"48"}' && parseSet('feature OSD') === null);
  let undo = recordUndo({}, ['set p_roll = 52', 'set d_roll = 42', 'set debug_mode = GYRO_SCALED'], { p_roll: '48', d_roll: '38' });
  undo = recordUndo(undo, ['set p_roll = 55'], { p_roll: '52' });
  check('undo keeps the first old value, skips unknown', JSON.stringify(undo) === '{"p_roll":"48","d_roll":"38"}', JSON.stringify(undo));
  const diff = ['# diff all', 'batch start', 'defaults nosave', 'board_name SPEEDYBEEF405V4', 'feature OSD', 'set gyro_lpf1_static_hz = 0', '# profile 0', 'profile 0', 'set d_roll = 40', 'set craft_name = My Quad', 'rateprofile 0', 'save', 'batch end'].join('\r\n');
  const cmds = restoreCommands(diff, { ...undo, debug_mode: 'NONE' });
  check(
    'restore: set lines + profiles + undo for keys missing from the diff',
    JSON.stringify(cmds) === JSON.stringify(['set gyro_lpf1_static_hz = 0', 'profile 0', 'set d_roll = 40', 'set craft_name = My Quad', 'rateprofile 0', 'set p_roll = 48', 'set debug_mode = NONE']),
    JSON.stringify(cmds),
  );
  check('restore: no blocked commands', !cmds.some((c) => /^(defaults|save|exit|batch|board_name)/.test(c)));
  let list = [];
  for (let i = 0; i < 7; i++) list = addBackup(list, { name: `b${i}`, at: i, text: 'x' });
  check('backups capped, newest first', list.length === MAX_BACKUPS && list[0].name === 'b6');
  list = addBackup(list, { name: 'b4', at: 99, text: 'y' });
  check('same name replaced', list.filter((b) => b.name === 'b4').length === 1 && list[0].at === 99);
}

// 3. PIDs: header vs FC, old values, header parsing from a real-format log header
{
  const fc = { roll: [48, 82, 38], pitch: [52, 88, 42], yaw: [45, 90, 3] };
  check('pidMismatch none', pidMismatch(fc, fc).length === 0 && pidMismatch(null, fc).length === 0);
  check('pidMismatch roll+yaw', pidMismatch({ ...fc, roll: [50, 82, 38], yaw: [45, 90, 0] }, fc).join() === 'roll,yaw');
  check('pidOld', pidOld(fc).d_pitch === '42' && pidOld(fc).i_yaw === '90' && Object.keys(pidOld(null)).length === 0);
  const lines = [
    'H Product:Blackbox flight data recorder by Nicholas Sherlock',
    'H Data version:2',
    'H Field I name:loopIteration,time',
    'H Field I signed:0,0',
    'H Field I predictor:0,0',
    'H Field I encoding:1,1',
    'H Field P predictor:6,2',
    'H Field P encoding:9,0',
    'H rollPID:47,84,36',
    'H pitchPID:51,88,40',
    'H yawPID:45,90,0',
    'H motorOutput:158,2047',
    '',
  ];
  const buf = new TextEncoder().encode(lines.join('\n'));
  const h = parseHeader(buf, 0, buf.length);
  const pid = headerPid(h.info);
  check('headerPid from header lines', JSON.stringify(pid) === JSON.stringify({ roll: [47, 84, 36], pitch: [51, 88, 40], yaw: [45, 90, 0] }), JSON.stringify(pid));
  check('motorRange', JSON.stringify(motorRange(h.info)) === '[158,2047]');
  check('headerPid missing axis -> null', headerPid({ rollPID: '1,2,3', pitchPID: '1,2,3' }) === null && headerPid({ rollPID: '1,x,3', pitchPID: '1,2,3', yawPID: '1,2,3' }) === null);
  check('motorRange absent -> null', motorRange({}) === null);
}

// 4. Checklist from FC facts
{
  const f = { ...emptyFacts(), connected: true, api: 46, pidLoopHz: 8000, bbDevice: 1, bbSampleRate: 3, bbDisabledMask: (1 << 2) | (1 << 10), debugIndex: 0, debugName: 'NONE', bidir: false, rpmHarmonics: 3, flash: { supported: true, total: 16e6, used: 12e6 } };
  const checks = prepareChecks(f);
  const by = Object.fromEntries(checks.map((c) => [c.id, c]));
  check('bestSampleRate 8k -> 1/4', bestSampleRate(8000) === 2 && bestSampleRate(4000) === 1 && bestSampleRate(1000) === 0);
  check('rate 1 kHz -> fix to 1/4', by.bbRate.status === 'fix' && by.bbRate.fix[0] === 'set blackbox_sample_rate = 1/4' && by.bbRate.old.blackbox_sample_rate === '1/8');
  check('debug NONE -> fix GYRO_SCALED', by.debug.status === 'fix' && by.debug.old.debug_mode === 'NONE');
  check('fields: setpoint + motors off -> fix', by.fields.status === 'fix' && by.fields.fix.join() === 'set blackbox_disable_setpoint = OFF,set blackbox_disable_motors = OFF');
  check('rpm warn only (no fix)', by.rpm.status === 'warn' && !by.rpm.fix);
  check('flash 75% warn', by.flash.status === 'warn' && by.flash.params.pct === 75);
  check('manual items', by.battery.status === 'manual' && by.space.status === 'manual');
  const all = allFixes(checks);
  check('fix all = 4 commands', all.commands.length === 4 && all.old.blackbox_disable_setpoint === 'ON', all.commands.join(' | '));
  check('fix all skips fixed', allFixes(checks, new Set(['bbRate', 'debug'])).commands.length === 2);
  const armed = prepareChecks({ ...f, armed: true });
  check('armed -> block', armed.find((c) => c.id === 'armed').status === 'block');
  const off = prepareChecks({ ...f, bbDevice: 0, sdSupported: false });
  check('device off + flash -> SPIFLASH', off.find((c) => c.id === 'bbDevice').fix[0] === 'set blackbox_device = SPIFLASH');
  check('needed fields bits', NEEDED_FIELDS.map((x) => x[0]).join() === '1,2,7,10');
  const good = prepareChecks({ ...f, bbSampleRate: 1, bbDisabledMask: 0, debugName: 'GYRO_SCALED', bidir: true });
  check('good setup: no fixes', allFixes(good).commands.length === 0);
}

// 5. Flight script and coach clock
{
  const s = SCRIPTS.basic;
  check('script: 8 steps, ends with land', s.length === 8 && s[s.length - 1].id === 'land' && s.find((x) => x.id === 'flips').optional);
  check('script seconds', scriptSeconds(s) === 70 && scriptSeconds(s, false) === 60);
  const p0 = coachAt(s, 0);
  check('coach start', p0.index === 0 && p0.left === 10 && !p0.done);
  const p1 = coachAt(s, 12.5);
  check('coach at 12.5 s -> roll', p1.index === 1 && p1.left === 8 && Math.abs(p1.frac - 0.25) < 1e-9);
  check('coach skips optional', coachAt(s, 50, true).index === 6 && coachAt(s, 50).index === 5);
  check('coach done at land', coachAt(s, 999).done && coachAt(s, 999).index === 7);
  check('startOf', startOf(s, 3) === 30 && startOf(s, 7, true) === 60);
}

// 6. Parts: FC prefill never overwrites user input; rules; typical builds; AI facts carry no names
{
  const f = { ...emptyFacts(), connected: true, cells: 6, capacityMah: 1300, protocol: 'DSHOT300', dshot: true, bidir: false, rpmHarmonics: 3, bbRateHz: 1000 };
  const m = mergeDetected({ ...emptyParts(), cells: 4 }, f);
  check('mergeDetected keeps typed cells', m.parts.cells === 4 && m.parts.capacityMah === 1300 && m.parts.escProtocol === 'DSHOT300' && !m.detected.includes('cells'));
  check('missing parts', missingParts(m.parts).includes('frameIn') && !missingParts(m.parts).includes('capacityMah'));
  const notes = ruleProfile({ ...m.parts, motorKv: 2600, frameIn: 5, style: 'freestyle' }, f).map((n) => n.code);
  check('rules', ['bidirOff', 'bbRateLow', 'cellsMismatch', 'freestyle', 'startFromCurrent'].every((c) => notes.includes(c)) && !notes.includes('highRpm'), notes.join(','));
  check('highRpm', ruleProfile({ ...emptyParts(), motorKv: 2600, cells: 6 }, emptyFacts()).some((n) => n.code === 'highRpm'));
  check('typical 5"', typicalBuild(5).stator === '2207' && typicalBuild(7).stator === '2807' && typicalBuild(null) === null);
  const txt = aiFacts({ ...emptyParts(), frameIn: 5 }, { ...f, board: 'SpeedyBee F405 V4' }).join('\n');
  check('aiFacts lists facts and unknowns', txt.includes('Frame: 5 in') && txt.includes('Unknown fields:') && txt.includes('Bidirectional DShot: off'));
  check('trend', trend(20, 10) === 'better' && trend(10, 20) === 'worse' && trend(10, 10.5) === 'same' && trend(null, 1) === null);
}

// 7. Offline analysis is never gated; jumping in Basic vs Expert; stored state is parsed defensively
{
  const g = { backup: null, armed: true, ticks: emptyTicks(), hasLog: false };
  const gb = { ...g, armed: false, backup: 'x' };
  check('log step open without backup / FC', blockFor('import', g) === null);
  const s0 = initialState();
  check('stepper (non-expert): cannot jump ahead', !canJump(s0, 'flight', gb, false));
  check('stepper (non-expert): log step always reachable', canJump(s0, 'import', g, false));
  check('expert: jump to any unblocked step', canJump(s0, 'flight', gb, true) && !canJump(s0, 'flight', g, true));
  check('result needs a log', !canJump({ ...s0, reached: 'propose' }, 'propose', g, true));
  const old = JSON.stringify({ v: 1, step: 'flight', reached: 'import', parts: { frameIn: 5 }, backup: 'before-pid-x', ticks: { battery: true }, fixed: ['debug'], undo: { debug_mode: 'NONE' }, beep: true });
  const p = parseState(old);
  check('migrated wizard state keeps fields', p.step === 'flight' && p.reached === 'import' && p.parts.frameIn === 5 && p.parts.propIn === null && p.backup === 'before-pid-x' && p.ticks.battery && !p.ticks.space && !p.ticks.switchOff && p.undo.debug_mode === 'NONE' && p.folded === false && p.started === true);
  // six-step states (parts, backup, prepare, ...) fold into the first step
  const six = parseState(JSON.stringify({ v: 1, step: 'backup', reached: 'prepare', backup: 'before-pid-x' }));
  check('six-step state folds into step one', six.step === 'prepare' && six.reached === 'prepare' && six.started === true);
  check('untouched six-step state shows the start screen', parseState(JSON.stringify({ v: 1, step: 'parts', reached: 'parts' })).started === false);
  check('started survives a reload', parseState(JSON.stringify({ ...initialState(), started: true, step: 'import', reached: 'import' })).started === true);
  check('broken state resets', parseState('{nope').step === 'prepare' && parseState(JSON.stringify({ v: 2 })).step === 'prepare');
  check('unknown step resets', parseState(JSON.stringify({ v: 1, step: 'wat' })).step === 'prepare');
}

// 8. Chirp path: switch detection, mode range, ARM conflict, checks with old values, script
{
  const base = new Array(16).fill(1500);
  base[4] = 1000; // AUX1 (arm)
  const now = base.slice();
  check('no move = no switch', detectAuxChange(base, now) === null);
  now[5] = 1650; // small move (< 300 us)
  check('small move ignored', detectAuxChange(base, now) === null);
  now[7] = 2000; // AUX4 flipped
  const ch = detectAuxChange(base, now);
  check('detects the moved AUX channel', ch && ch.aux === 3 && ch.fromUs === 1500 && ch.toUs === 2000, JSON.stringify(ch));
  now[9] = 2100; // AUX6 moved more: it wins
  check('largest move wins', detectAuxChange(base, now).aux === 5);
  check('sticks are not switches', detectAuxChange([1500, 1500, 1500, 1500], [2000, 1000, 1000, 2000]) === null);

  const r = rangeAround(2000);
  check('range around 2000 us', r.start === 40 && r.end === 48 && rangeContains(r, 2000), JSON.stringify(r));
  const mid = rangeAround(1500);
  check('range around 1500 us', rangeContains(mid, 1500) && !rangeContains(mid, 1000) && !rangeContains(mid, 2000));
  const low = rangeAround(1000);
  check('range around 1000 us', low.start === 0 && rangeContains(low, 1000));

  const R = (slot, id, aux, start, end) => ({ slot, id, aux, start, end, logic: 0, linkedTo: 0 });
  const empty = Array.from({ length: 20 }, (_, i) => emptyRange(i));
  const withArm = empty.map((x) => (x.slot === 0 ? R(0, 0, 0, 40, 48) : x));
  const boxes = [{ id: 0, name: 'ARM' }, { id: 62, name: 'CHIRP' }];
  check('chirp box found', chirpBoxId(boxes) === 62 && chirpBoxId([{ id: 0, name: 'ARM' }]) === null);
  const ok = planChirpBinding(withArm, 62, { aux: 3, fromUs: 1000, toUs: 2000 }, false);
  check('plan: free slot, range around the position', ok.ok && ok.plan.range.slot === 1 && ok.plan.range.id === 62 && ok.plan.range.aux === 3 && rangeContains(ok.plan.range, 2000) && ok.plan.replaced === null);
  const payload = ok.ok ? encodeSetModeRange(ok.plan.range) : null;
  check('MSP_SET_MODE_RANGE payload', payload && payload.length === 7 && payload[0] === 1 && payload[1] === 62 && payload[2] === 3);
  check('plan refuses the ARM channel', planChirpBinding(withArm, 62, { aux: 0, fromUs: 1000, toUs: 2000 }, false).reason === 'armConflict');
  check('plan refuses while armed', planChirpBinding(withArm, 62, { aux: 3, fromUs: 1000, toUs: 2000 }, true).reason === 'armed');
  check('plan refuses without CHIRP', planChirpBinding(withArm, null, { aux: 3, fromUs: 1000, toUs: 2000 }, false).reason === 'noChirp');
  const full = empty.map((x) => R(x.slot, 1, 5, 10, 20));
  check('plan refuses when all slots are taken', planChirpBinding(full, 62, { aux: 3, fromUs: 1000, toUs: 2000 }, false).reason === 'noSlot');
  const again = empty.map((x) => (x.slot === 4 ? R(4, 62, 1, 40, 48) : x.slot === 7 ? R(7, 62, 2, 40, 48) : x));
  const re = planChirpBinding(again, 62, { aux: 3, fromUs: 1000, toUs: 2000 }, false);
  check('plan replaces the old CHIRP assignment', re.ok && re.plan.range.slot === 4 && re.plan.replaced.aux === 1 && re.plan.writes.length === 2 && re.plan.writes[1].slot === 7 && re.plan.writes[1].start === re.plan.writes[1].end);
  check('chirpRanges', chirpRanges(again, 62).length === 2 && chirpRanges(again, null).length === 0);

  // checks: debug CHIRP, FF and D-Max with the old values recorded for the restore
  const f = {
    ...emptyFacts(),
    connected: true,
    api: 47,
    pid: { roll: [48, 82, 38], pitch: [52, 88, 42], yaw: [45, 90, 3] },
    ff: [120, 125, 120],
    dMax: [40, 46, 0],
    debugName: 'NONE',
    debugIndex: 0,
  };
  const cs = prepareChecks(f, 'chirp');
  const by = (id) => cs.find((c) => c.id === id);
  check('chirp: debug fix keeps the old value', by('debugChirp').status === 'fix' && by('debugChirp').fix[0] === 'set debug_mode = CHIRP' && by('debugChirp').old.debug_mode === 'NONE' && !by('debug'));
  check('chirp: FF fix', by('chirpFf').status === 'fix' && by('chirpFf').fix.length === 3 && by('chirpFf').old.f_roll === '120');
  check('chirp: D-Max fix only where it is on', by('chirpDmax').fix.join() === 'set d_max_roll = 38,set d_max_pitch = 42' && by('chirpDmax').old.d_max_pitch === '46');
  const done = prepareChecks({ ...f, debugName: 'CHIRP', ff: [0, 0, 0], dMax: [38, 42, 0] }, 'chirp');
  check('chirp: all ok when prepared', ['debugChirp', 'chirpFf', 'chirpDmax'].every((id) => done.find((c) => c.id === id).status === 'ok'));
  check('sticks path has no chirp checks', !prepareChecks(f).some((c) => c.id.startsWith('chirp')) && prepareChecks(f).some((c) => c.id === 'debug'));
  const fixes = allFixes(cs);
  check('fix all collects commands and old values', fixes.commands.includes('set f_pitch = 0') && fixes.old.debug_mode === 'NONE');
  const undo = recordUndo({}, fixes.commands, fixes.old);
  const back = chirpRestoreCommands(undo);
  check('restore puts FF / D-Max / debug back', back.includes('set f_roll = 120') && back.includes('set d_max_pitch = 46') && back.includes('set debug_mode = NONE') && !back.some((c) => c.includes('d_max_yaw')), back.join('; '));
  check('nothing to restore without changes', chirpRestoreCommands({}).length === 0);
  const bb = prepareChecks({ ...f, api: 47, bbDisabledMask: (1 << 9) | (1 << 13) }, 'chirp').find((c) => c.id === 'fields');
  check('chirp needs debug and unfiltered gyro fields', bb.status === 'fix' && bb.fix.includes('set blackbox_disable_debug = OFF') && bb.fix.includes('set blackbox_disable_gyrounfilt = OFF'));

  // script and gates
  const cs2 = SCRIPTS.chirp;
  const axes = cs2.filter((s) => ['chirpRoll', 'chirpPitch', 'chirpYaw'].includes(s.id)).map((s) => s.id);
  check('chirp script: roll, pitch, yaw, twice', axes.join() === 'chirpRoll,chirpPitch,chirpYaw,chirpRoll,chirpPitch,chirpYaw');
  check('chirp script: second round is optional', cs2.filter((s) => s.optional).length === 6 && !cs2.slice(0, 9).some((s) => s.optional) && scriptSeconds(cs2, false) < scriptSeconds(cs2));
  check('chirp script ends untimed', cs2[cs2.length - 1].seconds === 0 && coachAt(cs2, 9999, false).done);
  const g = { backup: 'x', armed: false, ticks: emptyTicks(), hasLog: false, needSwitch: true };
  check('flight needs the CHIRP switch', blockFor('flight', g) === 'needSwitch' && blockFor('flight', { ...g, needSwitch: false }) === null);
  check('method defaults to chirp and survives parsing', initialState().method === 'chirp' && parseState(JSON.stringify({ v: 1, method: 'sticks' })).method === 'sticks' && parseState(JSON.stringify({ v: 1, method: 'x' })).method === 'chirp');
}

assert.equal(fails, 0, `${fails} checks failed`);
console.log('wizard OK');
