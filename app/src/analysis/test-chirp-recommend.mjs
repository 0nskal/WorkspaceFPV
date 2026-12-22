// CHIRP recommendation: rules on analytic loops (known PM / Ms), slider mapping, gates, D never touched.
import { recommendFromChirp, chirpSaturation, PM_TARGET_DEG } from './chirp-recommend.ts';
import { analyzeChirp } from './chirp.ts';
import { synthChirpLog } from './synth-chirp.ts';

let fails = 0;
function check(name, ok, info = '') {
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${info}`);
  if (!ok) fails++;
}

// L(jw) = k / (jw (1 + jw/wp)): crossover at fc, phase margin pm = 90 - atan(fc/fp)
function loopAxis(axis, { fc = 30, pm = 62, coh = 0.98, extra = null, tDbAt = null } = {}) {
  const wc0 = 2 * Math.PI * fc;
  const wp = wc0 / Math.tan(((90 - pm) * Math.PI) / 180);
  const k = wc0 * Math.hypot(1, wc0 / wp);
  const bode = [];
  const n = 60;
  for (let i = 0; i < n; i++) {
    const hz = 500 ** (i / (n - 1));
    const w = 2 * Math.PI * hz;
    let mag = k / w / Math.hypot(1, w / wp);
    let ph = -90 - (Math.atan(w / wp) * 180) / Math.PI;
    if (extra && Math.abs(Math.log(hz / extra.hz)) < 0.05) {
      mag = extra.mag;
      ph = extra.ph;
    }
    const re = 1 + mag * Math.cos((ph * Math.PI) / 180);
    const im = mag * Math.sin((ph * Math.PI) / 180);
    const s = 1 / Math.hypot(re, im);
    const hit = tDbAt && Math.abs(Math.log(hz / tDbAt.hz)) < 0.05;
    bode.push({ hz, tDb: hit ? tDbAt.db : 20 * Math.log10(mag * s), tDeg: 0, sDb: 20 * Math.log10(s), lDb: 20 * Math.log10(mag), lDeg: ph, coh });
  }
  return { axis, runs: 1, seconds: 20, bode, bandwidthHz: null, tPeakDb: 0, tPeakHz: 0, sMaxDb: 0, sMaxHz: 0, crossoverHz: fc, phaseMarginDeg: pm, gainMarginDb: null, coherence: coh, step: null, overshoot: null, riseMs: null, rating: 'good' };
}
const result = (r, p, y) => ({ runs: [], axes: [r, p, y], config: {}, ffOn: false, advice: [] });
const cur = (o = {}) => ({ sliders: { simplified_pi_gain: 100, simplified_pitch_pi_gain: 100 }, simplifiedMode: true, ffZero: true, dmaxOff: true, ...o });

// good drone: PM ~62, crossover 30 Hz -> ok, nothing to change
{
  const rec = recommendFromChirp(result(loopAxis(0, { pm: 62 }), loopAxis(1, { pm: 62 }), loopAxis(2, { fc: 12, pm: 80 })), cur());
  check('good: all ok', rec.axes.every((a) => a.status === 'ok' && a.reason === 'good'), JSON.stringify(rec.axes.map((a) => [a.status, a.pmDeg, a.msAbs])));
  check('good: no sliders, no cli, no factor', !rec.sliders.length && !rec.cli.length && rec.axes.every((a) => a.gainFactor === null));
  check('good: pm measured near 62', Math.abs(rec.axes[0].pmDeg - 62) < 4, String(rec.axes[0].pmDeg));
  check('good: pmUpperBound warning, no disarm warning', rec.warnings.includes('pmUpperBound') && !rec.warnings.includes('firstFlightDisarm'));
}

// low PM -> lower gain, within the round limit
{
  const rec = recommendFromChirp(result(loopAxis(0, { pm: 38 }), loopAxis(1, { pm: 62 }), null), cur());
  const r = rec.axes[0];
  check('lowPM: improve/lowMargin', r.status === 'improve' && r.reason === 'lowMargin', `${r.status} ${r.reason}`);
  check('lowPM: factor 0.75..1', r.gainFactor !== null && r.gainFactor >= 0.75 && r.gainFactor < 1, String(r.gainFactor));
  check('lowPM: global slider lowered', rec.sliders.some((s) => s.cli === 'simplified_pi_gain' && s.to < s.from), JSON.stringify(rec.sliders));
  check('lowPM: pitch (ok) kept via pitch slider', rec.axes[1].gainFactor === null || Math.abs(rec.axes[1].gainFactor - 1) < 0.02, String(rec.axes[1].gainFactor));
  check('lowPM: cli ends with apply, disarm warning', rec.cli.at(-1) === 'simplified_tuning apply' && rec.warnings.includes('firstFlightDisarm'));
  check('missing axis -> nodata/missing', rec.axes[2].status === 'nodata' && rec.axes[2].reason === 'missing' && rec.axes[2].gainFactor === null);
}

// big headroom + low crossover -> raise, limited to +25 %
{
  const rec = recommendFromChirp(result(loopAxis(0, { fc: 14, pm: 85 }), null, null), cur());
  const r = rec.axes[0];
  check('sluggish: improve', r.status === 'improve' && r.reason === 'sluggish', `${r.status} ${r.reason}`);
  check('sluggish: factor in (1, 1.25]', r.gainFactor > 1 && r.gainFactor <= 1.25, String(r.gainFactor));
  const sl = rec.sliders.find((s) => s.cli === 'simplified_pi_gain');
  check('sluggish: slider raised, max +25', !!sl && sl.to > sl.from && sl.to <= 125, JSON.stringify(sl));
  const y = recommendFromChirp(result(null, null, loopAxis(2, { fc: 10, pm: 90 })), cur());
  check('yaw sluggish -> ok, no raise', y.axes[2].status === 'ok' && !y.cli.length);
}

// resonance back-off
{
  const mid = recommendFromChirp(result(loopAxis(0, { pm: 64, tDbAt: { hz: 90, db: 4 } }), null, null), cur());
  const high = recommendFromChirp(result(loopAxis(0, { pm: 64, tDbAt: { hz: 90, db: 7 } }), null, null), cur());
  check('resonance 4 dB -> x0.9', mid.axes[0].reason === 'resonance' && Math.abs(mid.axes[0].gainFactor - 0.9) < 0.02, `${mid.axes[0].reason} ${mid.axes[0].gainFactor}`);
  check('resonance 7 dB -> x0.75', high.axes[0].reason === 'resonance' && Math.abs(high.axes[0].gainFactor - 0.75) < 0.02, `${high.axes[0].reason} ${high.axes[0].gainFactor}`);
  check('resonance: tPeak reported', mid.axes[0].tPeakDb >= 4);
}

// low coherence -> nodata, no proposal, no boundary values
{
  const rec = recommendFromChirp(result(loopAxis(0, { pm: 30, coh: 0.2 }), loopAxis(1, { pm: 62 }), null), cur());
  const r = rec.axes[0];
  check('lowCoh: nodata/lowCoherence', r.status === 'nodata' && r.reason === 'lowCoherence' && r.gainFactor === null);
  check('lowCoh: pm/ms/crossover null', r.pmDeg === null && r.msAbs === null && r.crossoverHz === null && !r.coherenceOk);
  check('lowCoh: warning, no sliders', rec.warnings.includes('lowCoherence') && !rec.sliders.length);
}

// saturation -> nodata
{
  const rec = recommendFromChirp(result(loopAxis(0, { pm: 38 }), null, null), cur({ saturation: [0.2, null, null] }));
  check('saturated: nodata, no proposal, warning', rec.axes[0].reason === 'saturated' && rec.axes[0].gainFactor === null && !rec.cli.length && rec.warnings.includes('saturation'));
}

// Ms limit: one point with |1+L| = 1/Ms near 120 Hz (phase -180, |L| = 1 - 1/Ms)
{
  const at = (ms) => recommendFromChirp(result(loopAxis(0, { pm: 66, extra: { hz: 120, mag: 1 - 1 / ms, ph: -180 } }), null, null), cur()).axes[0];
  const a = at(1.9);
  const b = at(2.1);
  check('Ms 1.9 not highMs', a.reason !== 'highMs', `${a.status} ${a.reason} ms=${a.msAbs}`);
  check('Ms 2.1 -> risky/highMs, lower gain', b.status === 'risky' && b.reason === 'highMs' && b.gainFactor !== null && b.gainFactor < 1, `${b.status} ${b.reason} ${b.gainFactor} ms=${b.msAbs}`);
}

// presets
{
  const ax = () => result(loopAxis(0, { pm: 52 }), null, null);
  const ag = recommendFromChirp(ax(), cur(), 'aggressive').axes[0];
  const co = recommendFromChirp(ax(), cur(), 'conservative').axes[0];
  check('preset targets 50/60/72.5', PM_TARGET_DEG.aggressive === 50 && PM_TARGET_DEG.normal === 60 && PM_TARGET_DEG.conservative === 72.5);
  check('PM 52: aggressive ok, conservative lowers', ag.status === 'ok' && co.status !== 'ok' && co.gainFactor < 1, `${ag.status} / ${co.status} ${co.gainFactor}`);
}

// D never changes
{
  const sim = recommendFromChirp(result(loopAxis(0, { pm: 38 }), loopAxis(1, { pm: 38 }), loopAxis(2, { pm: 38 })), cur());
  const raw = recommendFromChirp(result(loopAxis(0, { pm: 38 }), loopAxis(1, { pm: 38 }), null), cur({ simplifiedMode: false, sliders: { p_roll: 45, i_roll: 80, d_roll: 30, p_pitch: 47, i_pitch: 84, d_pitch: 34 } }));
  const all = [...sim.cli, ...raw.cli, ...sim.sliders.map((s) => s.cli)].join(' ').replace(/simplified_pi_gain|simplified_pitch_pi_gain|simplified_tuning apply/g, '');
  check('no D / filter / master / ff in output', !/d_|dterm|filter|master|feedforward|gyro|dmax/i.test(all), all);
  check('raw: set p_roll / i_roll, no sliders', raw.cli.includes('set p_roll = ' + Math.round(45 * raw.axes[0].gainFactor)) && raw.cli.some((l) => l.startsWith('set i_roll =')) && !raw.sliders.length, raw.cli.join(' | '));
  check('simplified yaw pulls the shared factor down', sim.axes[2].gainFactor !== null && sim.axes[2].gainFactor < 1);
}

// warnings for FF / D-Max during the test
{
  const rec = recommendFromChirp(result(loopAxis(0, { pm: 62 }), null, null), cur({ ffZero: false, dmaxOff: false }));
  check('ff + dmax warnings', rec.warnings.includes('ffOnDuringTest') && rec.warnings.includes('dmaxOnDuringTest'));
}

// end to end: synthetic chirp flight -> analysis -> recommendation
{
  const log = synthChirpLog({ seconds: 20, seed: 11 });
  const an = analyzeChirp(log);
  const rec = recommendFromChirp(an, cur({ saturation: chirpSaturation(log, an.runs) }));
  check('e2e: 3 axes, no NaN', rec.axes.length === 3 && rec.axes.every((a) => [a.pmDeg, a.msAbs, a.crossoverHz].every((v) => v === null || Number.isFinite(v))), JSON.stringify(rec.axes.map((a) => [a.axis, a.status, a.reason, a.pmDeg, a.msAbs, a.gainFactor])));
  check('e2e: factors inside round limit', rec.axes.every((a) => a.gainFactor === null || (a.gainFactor >= 0.74 && a.gainFactor <= 1.26)));
}

console.log(fails ? `\n${fails} FAILED` : '\nall ok');
process.exit(fails ? 1 : 0);
