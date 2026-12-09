/**
 * Visual learning diagrams for Betaflight tabs (ELRS, PID Tuning, Flight Modes, Power, Failsafe, Config, Ports).
 * Every SVG uses the 2.0 design tokens (--w-*) so it adapts automatically to Dark and Light themes.
 */
import elrsImg from '../assets/img/elrs.webp';
import { escapeHtml } from './dom';
import { fmtNum, t } from '../i18n';

/** Side view of a quad (props on top, camera at the front = +x), centred on 0,0 before the transform. */
function quadSide(x: number, y: number, rot = 0, cls = ''): string {
  return `<g class="ln-q${cls ? ` ${cls}` : ''}" transform="translate(${x} ${y}) rotate(${rot})">
    <line class="ln-q-bar" x1="-24" y1="0" x2="24" y2="0"/>
    <rect class="ln-q-mot" x="-27" y="-5" width="6" height="5" rx="1"/>
    <rect class="ln-q-mot" x="21" y="-5" width="6" height="5" rx="1"/>
    <ellipse class="ln-q-prop" cx="-24" cy="-6.5" rx="12" ry="1.8"/>
    <ellipse class="ln-q-prop" cx="24" cy="-6.5" rx="12" ry="1.8"/>
    <rect class="ln-q-body" x="-10" y="-5" width="20" height="9" rx="3"/>
    <rect class="ln-q-cam" x="8" y="-3" width="5" height="5" rx="1"/>
  </g>`;
}

/** Filled bow-tie: every tilt between -deg and +deg around the horizontal through cx,cy. */
function tiltSector(cx: number, cy: number, r: number, deg: number): string {
  if (deg <= 0) return '';
  if (deg >= 90) return `<circle class="ln-angle-fill" cx="${cx}" cy="${cy}" r="${r}"/>`;
  const a = (deg * Math.PI) / 180;
  const dx = (Math.cos(a) * r).toFixed(1);
  const dy = (Math.sin(a) * r).toFixed(1);
  return `<path class="ln-angle-fill" d="M${cx} ${cy} l${dx} -${dy} A${r} ${r} 0 0 1 ${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)} Z M${cx} ${cy} l-${dx} ${dy} A${r} ${r} 0 0 1 ${(cx - Math.cos(a) * r).toFixed(1)} ${(cy - Math.sin(a) * r).toFixed(1)} Z"/>`;
}

/** Arrow-head marker with an id unique per SVG (several diagrams can be on screen, some hidden). */
let arrowN = 0;
function arrow(): { defs: string; url: string } {
  const id = `ln-arr-${++arrowN}`;
  return {
    defs: `<defs><marker id="${id}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="context-stroke"/></marker></defs>`,
    url: `url(#${id})`,
  };
}

/* ==========================================================================
 * 1. ELRS Hero (existing X-ray render + live TX / RX / Link status pills)
 * ========================================================================== */
export interface ElrsHeroState {
  tx: string;
  rx: string;
  rssi: string;
  compat: 'ok' | 'warn' | 'unknown';
}

export function elrsHeroHtml(s: ElrsHeroState): string {
  const badgeCls = s.compat === 'ok' ? 'ok' : s.compat === 'warn' ? 'warn' : 'idle';
  const badgeTxt = s.compat === 'ok' ? t('learn.elrs.match') : s.compat === 'warn' ? t('learn.elrs.mismatch') : t('learn.elrs.unknown');
  return `<section class="ln-elrs-hero" aria-label="${escapeHtml(t('learn.elrs.aria'))}">
    <div class="ln-elrs-stage">
    <img class="ln-elrs-img" src="${elrsImg}" alt="" decoding="async" draggable="false" />
    <div class="ln-elrs-pill tx">
      <span class="ln-elrs-k">${escapeHtml(t('learn.elrs.tx'))}</span>
      <strong class="mono">${escapeHtml(s.tx || t('learn.elrs.notSet'))}</strong>
    </div>
    <div class="ln-elrs-pill mid ${badgeCls}">
      <span class="ln-elrs-dot"></span>
      <span>${escapeHtml(badgeTxt)}</span>
      <b class="mono" data-live="rssi">${escapeHtml(s.rssi)}</b>
    </div>
    <div class="ln-elrs-pill rx">
      <span class="ln-elrs-k">${escapeHtml(t('learn.elrs.rx'))}</span>
      <strong class="mono">${escapeHtml(s.rx ? `ELRS ${s.rx}` : t('learn.elrs.notRead'))}</strong>
    </div>
    </div>
  </section>`;
}

/* ==========================================================================
 * 2. PID Tuning Visual Guide (Step-response curves for P/I/D/F + 3 Axes)
 * ========================================================================== */
function stepCurve(path: string, extra = ''): string {
  return `<svg class="ln-svg" viewBox="0 0 180 76" aria-hidden="true">
    <line class="ln-grid" x1="12" y1="62" x2="170" y2="62"/>
    <line class="ln-grid" x1="12" y1="14" x2="12" y2="62"/>
    <path class="ln-target" d="M12 62 H34 V22 H168"/>
    ${extra}
    <path class="ln-curve" d="${path}"/>
  </svg>`;
}

function axesMiniSvg(): string {
  const a = arrow();
  // quad seen from above, nose up; the arrows stay outside the frame so nothing crosses the motors
  const prop = (x: number, y: number) => `<circle class="ln-prop" cx="${x}" cy="${y}" r="12"/>`;
  return `<svg class="ln-axes-svg" viewBox="0 0 220 136" aria-hidden="true">
    ${a.defs}
    <g class="ln-quad-frame">
      <line x1="80" y1="40" x2="140" y2="96" stroke-width="5" stroke-linecap="round"/>
      <line x1="140" y1="40" x2="80" y2="96" stroke-width="5" stroke-linecap="round"/>
      ${prop(80, 40)}${prop(140, 40)}${prop(80, 96)}${prop(140, 96)}
      <rect x="100" y="52" width="20" height="32" rx="6"/>
      <polygon points="110,42 103,52 117,52" class="ln-front"/>
    </g>
    <path class="ln-ax ln-ax-roll" d="M46 96 C30 82, 30 54, 46 40" marker-end="${a.url}"/>
    <path class="ln-ax ln-ax-pitch" d="M84 16 C98 8, 122 8, 136 16" marker-end="${a.url}"/>
    <path class="ln-ax ln-ax-yaw" d="M168 124 C150 132, 70 132, 52 124" marker-end="${a.url}"/>
  </svg>`;
}

export function pidGuideHtml(): string {
  const cards: Array<{ id: string; title: string; desc: string; svg: string }> = [
    {
      id: 'p',
      title: t('learn.pid.pTitle'),
      desc: t('learn.pid.pDesc'),
      svg: stepCurve(
        'M12 62 H34 C44 62, 48 12, 58 12 C67 12, 70 29, 80 28 C90 27, 94 20, 108 22 H168',
        '<path class="ln-curve-alt" d="M12 62 H34 C54 62, 66 36, 102 25 C124 22, 145 22, 168 22"/>',
      ),
    },
    {
      id: 'i',
      title: t('learn.pid.iTitle'),
      desc: t('learn.pid.iDesc'),
      svg: stepCurve(
        'M12 62 H34 C44 62, 50 22, 66 22 H168',
        '<path class="ln-curve-alt" d="M12 62 H34 C44 62, 50 26, 72 28 C100 31, 134 36, 168 40"/>',
      ),
    },
    {
      id: 'd',
      title: t('learn.pid.dTitle'),
      desc: t('learn.pid.dDesc'),
      svg: stepCurve(
        'M12 62 H34 C44 62, 50 22, 64 22 H168',
        '<path class="ln-curve-warn" d="M12 62 H34 C44 62, 48 10, 58 10 C68 10, 72 30, 84 26 C95 22, 108 22, 168 22"/>',
      ),
    },
    {
      id: 'f',
      title: t('learn.pid.fTitle'),
      desc: t('learn.pid.fDesc'),
      svg: stepCurve(
        'M12 62 H34 C38 62, 42 22, 50 22 H168',
        '<path class="ln-curve-alt" d="M12 62 H34 C52 62, 62 24, 84 22 H168"/>',
      ),
    },
  ];
  return `<section class="bf-panel ln-card ln-pid">
    <header class="ln-head">
      <div>
        <span class="bf-legend">${escapeHtml(t('learn.pid.title'))}</span>
        <p class="ln-sub">${escapeHtml(t('learn.pid.sub'))}</p>
      </div>
      <div class="ln-legend">
        <span><i class="ln-sw target"></i>${escapeHtml(t('learn.pid.target'))}</span>
        <span><i class="ln-sw actual"></i>${escapeHtml(t('learn.pid.actual'))}</span>
      </div>
    </header>
    <div class="ln-pid-layout">
      <div class="ln-pid-grid">
        ${cards
          .map(
            (c) => `<article class="ln-mini" data-pid-term="${c.id}">
              ${c.svg}
              <b>${escapeHtml(c.title)}</b>
              <p>${escapeHtml(c.desc)}</p>
            </article>`,
          )
          .join('')}
      </div>
      <aside class="ln-axes">
        <b>${escapeHtml(t('learn.pid.axesTitle'))}</b>
        ${axesMiniSvg()}
        <ul>
          <li><i class="ln-dot roll"></i>${escapeHtml(t('learn.pid.roll'))}</li>
          <li><i class="ln-dot pitch"></i>${escapeHtml(t('learn.pid.pitch'))}</li>
          <li><i class="ln-dot yaw"></i>${escapeHtml(t('learn.pid.yaw'))}</li>
        </ul>
      </aside>
    </div>
  </section>`;
}

/* ==========================================================================
 * 3. Flight Modes Visual Strip (Angle / Horizon / Acro / Turtle)
 * ========================================================================== */
function modeSvg(kind: 'angle' | 'horizon' | 'acro' | 'turtle'): string {
  const a = arrow();
  const open = `<svg class="ln-mode-svg" viewBox="0 0 140 84" aria-hidden="true">${a.defs}`;
  if (kind === 'angle') {
    // tilt is capped: the quad leans at most to the edge of the green sector and comes back level
    return `${open}
      ${tiltSector(60, 46, 66, 30)}
      <line class="ln-grid" x1="4" y1="46" x2="136" y2="46" stroke-dasharray="3 3"/>
      ${quadSide(60, 46, -30)}
      <path class="ln-ax ln-ax-ok" d="M104 16 C112 22, 116 32, 116 42" marker-end="${a.url}"/>
    </svg>`;
  }
  if (kind === 'horizon') {
    // levels like Angle near centre stick, a full stick still flips it
    return `${open}
      <line class="ln-grid" x1="10" y1="50" x2="130" y2="50" stroke-dasharray="3 3"/>
      ${quadSide(40, 50, 0)}
      <path class="ln-ax ln-ax-live" d="M100 62 A20 20 0 1 1 112 58" marker-end="${a.url}"/>
    </svg>`;
  }
  if (kind === 'acro') {
    // stick back to centre and it keeps the angle: same tilt along the whole path
    return `${open}
      ${quadSide(30, 60, 40, 'ghost')}
      ${quadSide(64, 46, 40, 'ghost')}
      ${quadSide(98, 32, 40)}
      <line class="ln-ax ln-ax-live" x1="118" y1="28" x2="132" y2="22" marker-end="${a.url}"/>
    </svg>`;
  }
  return `${open}
    <line class="ln-grid" x1="10" y1="66" x2="130" y2="66"/>
    ${quadSide(70, 57, 180, 'turtle')}
    <path class="ln-ax ln-ax-warn" d="M44 50 C44 18, 96 18, 98 40" marker-end="${a.url}"/>
  </svg>`;
}

export function modesGuideHtml(): string {
  const items: Array<{ id: 'angle' | 'horizon' | 'acro' | 'turtle'; title: string; desc: string }> = [
    { id: 'angle', title: t('learn.modes.angleTitle'), desc: t('learn.modes.angleDesc') },
    { id: 'horizon', title: t('learn.modes.horizonTitle'), desc: t('learn.modes.horizonDesc') },
    { id: 'acro', title: t('learn.modes.acroTitle'), desc: t('learn.modes.acroDesc') },
    { id: 'turtle', title: t('learn.modes.turtleTitle'), desc: t('learn.modes.turtleDesc') },
  ];
  return `<section class="bf-panel ln-card ln-modes">
    <header class="ln-head">
      <div>
        <span class="bf-legend">${escapeHtml(t('learn.modes.title'))}</span>
        <p class="ln-sub">${escapeHtml(t('learn.modes.sub'))}</p>
      </div>
    </header>
    <div class="ln-modes-grid">
      ${items
        .map(
          (m) => `<article class="ln-mini ln-mode-card">
            ${modeSvg(m.id)}
            <b>${escapeHtml(m.title)}</b>
            <p>${escapeHtml(m.desc)}</p>
          </article>`,
        )
        .join('')}
    </div>
  </section>`;
}

/* ==========================================================================
 * 4. Interactive LiPo Cell Voltage Gauge (Power tab)
 * ========================================================================== */
const LIPO_MIN_V = 3.0;
const LIPO_MAX_V = 4.35;
const lipoPct = (v: number) => Math.max(0, Math.min(100, ((v - LIPO_MIN_V) / (LIPO_MAX_V - LIPO_MIN_V)) * 100));
/** Labels near the ends hang inward so they never leave the card. */
const edge = (pct: number) => (pct > 82 ? ' edge-r' : pct < 12 ? ' edge-l' : '');

export interface LipoGaugeState {
  minCell: number;
  warnCell: number;
  maxCell: number;
  liveCell: number | null;
}

const ZONES: Array<{ id: string; from: number; to: number }> = [
  { id: 'danger', from: 3.0, to: 3.3 },
  { id: 'land', from: 3.3, to: 3.5 },
  { id: 'flight', from: 3.5, to: 4.2 },
  { id: 'full', from: 4.2, to: 4.35 },
];

function lipoMark(k: 'min' | 'warn' | 'max', v: number, label: string): string {
  const pct = lipoPct(v);
  return `<span class="ln-lipo-mark ${k}${edge(pct)}" data-lipo="${k}" style="left:${pct.toFixed(1)}%"><i></i><small class="mono">${escapeHtml(label)} ${fmtNum(v, 2)} V</small></span>`;
}

export function lipoGaugeHtml(s: LipoGaugeState): string {
  return `<section class="bf-panel wide ln-card ln-lipo" data-lipo-gauge>
    <header class="ln-head">
      <div>
        <span class="bf-legend">${escapeHtml(t('learn.power.title'))}</span>
        <p class="ln-sub">${escapeHtml(t('learn.power.sub'))}</p>
      </div>
      <span class="ln-lipo-live mono" data-lipo="live">${escapeHtml(s.liveCell ? t('learn.power.liveCell', { v: fmtNum(s.liveCell, 2) }) : t('learn.power.usbOnly'))}</span>
    </header>
    <div class="ln-lipo-track-wrap">
      <div class="ln-lipo-marks">
        ${lipoMark('min', s.minCell, t('learn.power.minMark'))}
        ${lipoMark('max', s.maxCell, t('learn.power.maxMark'))}
      </div>
      <div class="ln-lipo-bar">
        ${ZONES.map((z) => `<div class="ln-lipo-z ${z.id}" style="width:${(lipoPct(z.to) - lipoPct(z.from)).toFixed(1)}%"><span>${escapeHtml(t(`learn.power.${z.id}` as 'learn.power.land'))}</span></div>`).join('')}
        <span class="ln-lipo-needle${s.liveCell ? ' on' : ''}" data-lipo="needle" style="left:${lipoPct(s.liveCell ?? 3.8).toFixed(1)}%"></span>
      </div>
      <div class="ln-lipo-marks below">
        ${lipoMark('warn', s.warnCell, t('learn.power.warnMark'))}
      </div>
      <div class="ln-lipo-ticks mono">
        ${[3.0, 3.5, 3.8, 4.2].map((v) => `<span style="left:${lipoPct(v).toFixed(1)}%">${fmtNum(v, 1)}</span>`).join('')}
      </div>
      <ul class="ln-lipo-legend">
        ${ZONES.map((z) => `<li><i class="${z.id}"></i>${escapeHtml(t(`learn.power.${z.id}` as 'learn.power.land'))} <span class="mono">${fmtNum(z.from, 1)}–${fmtNum(z.to, z.to === 4.35 ? 2 : 1)} V</span></li>`).join('')}
      </ul>
    </div>
  </section>`;
}

export function updateLipoGauge(root: Element, s: LipoGaugeState): void {
  const g = root.querySelector('[data-lipo-gauge]');
  if (!g) return;
  const move = (k: 'min' | 'warn' | 'max', v: number, label: string) => {
    const el = g.querySelector<HTMLElement>(`[data-lipo="${k}"]`);
    if (!el || !Number.isFinite(v)) return;
    const pct = lipoPct(v);
    el.style.left = `${pct.toFixed(1)}%`;
    el.classList.toggle('edge-r', pct > 82);
    el.classList.toggle('edge-l', pct < 12);
    const sm = el.querySelector('small');
    if (sm) sm.textContent = `${label} ${fmtNum(v, 2)} V`;
  };
  move('min', s.minCell, t('learn.power.minMark'));
  move('warn', s.warnCell, t('learn.power.warnMark'));
  move('max', s.maxCell, t('learn.power.maxMark'));
  const needle = g.querySelector<HTMLElement>('[data-lipo="needle"]');
  if (needle) {
    needle.classList.toggle('on', s.liveCell !== null);
    if (s.liveCell !== null) needle.style.left = `${lipoPct(s.liveCell).toFixed(1)}%`;
  }
  const live = g.querySelector<HTMLElement>('[data-lipo="live"]');
  if (live) live.textContent = s.liveCell !== null ? t('learn.power.liveCell', { v: fmtNum(s.liveCell, 2) }) : t('learn.power.usbOnly');
}

/* ==========================================================================
 * 5. Dynamic Failsafe Trajectory Diagram (Failsafe tab)
 * ========================================================================== */
export function failsafeDiagramHtml(procedure: number, delaySec: number): string {
  const proc = procedure === 2 ? 'gps' : procedure === 0 ? 'land' : 'drop';
  const s2Title = proc === 'gps' ? t('learn.failsafe.s2GpsTitle') : proc === 'land' ? t('learn.failsafe.s2LandTitle') : t('learn.failsafe.s2DropTitle');
  const s2Desc = proc === 'gps' ? t('learn.failsafe.s2GpsDesc') : proc === 'land' ? t('learn.failsafe.s2LandDesc') : t('learn.failsafe.s2DropDesc');

  // ground at y=90; every stage-2 path ends on it
  const pathSvg =
    proc === 'gps'
      ? `<path class="ln-fs-path ok" d="M180 50 C200 50, 206 22, 232 22 H330 C352 22, 362 50, 366 88" fill="none"/>
         <circle class="ln-fs-home" cx="366" cy="88" r="5"/>
         <text class="ln-fs-lbl strong" x="366" y="78" text-anchor="end" dx="-9">${escapeHtml(t('learn.failsafe.home'))}</text>`
      : proc === 'land'
        ? `<path class="ln-fs-path warn" d="M180 50 C230 50, 280 70, 330 88" fill="none"/>
           <circle class="ln-fs-dot warn" cx="330" cy="88" r="4.5"/>`
        : `<path class="ln-fs-path fail" d="M180 50 C196 50, 206 64, 212 88" fill="none" stroke-dasharray="4 3"/>
           <circle class="ln-fs-dot fail" cx="212" cy="88" r="4.5"/>`;

  return `<section class="bf-panel wide ln-card ln-fs" data-fs-diagram>
    <header class="ln-head">
      <div><span class="bf-legend">${escapeHtml(t('learn.failsafe.title'))}</span></div>
    </header>
    <div class="ln-fs-grid">
      <svg class="ln-fs-svg" viewBox="0 0 400 104" aria-hidden="true">
        <line class="ln-fs-ground" x1="0" y1="90" x2="400" y2="90"/>
        <!-- Stage 1 hold -->
        <path class="ln-fs-s1" d="M82 50 H180" fill="none"/>
        ${quadSide(46, 50, 0)}
        <text class="ln-fs-lbl strong" x="46" y="28" text-anchor="middle">${escapeHtml(t('learn.failsafe.linkLost'))}</text>
        <line class="ln-grid" x1="180" y1="14" x2="180" y2="90" stroke-dasharray="3 3"/>
        <text class="ln-fs-lbl" x="122" y="68" text-anchor="middle">${fmtNum(delaySec, 1)} s</text>
        <!-- Stage 2 trajectory -->
        ${pathSvg}
      </svg>
      <div class="ln-fs-copy">
        <div class="ln-fs-step">
          <b>${escapeHtml(t('learn.failsafe.s1Title'))}</b>
          <p>${escapeHtml(t('learn.failsafe.s1Desc', { s: fmtNum(delaySec, 1) }))}</p>
        </div>
        <div class="ln-fs-step ${proc}">
          <b>${escapeHtml(s2Title)}</b>
          <p>${escapeHtml(s2Desc)}</p>
        </div>
      </div>
    </div>
  </section>`;
}

/* ==========================================================================
 * 6. Config Visuals (Props-In vs Props-Out + Small Angle arming arc)
 * ========================================================================== */
function propsQuadSvg(reversed: boolean): string {
  // Props-in: M4(FL)=CW, M2(FR)=CCW, M3(RL)=CCW, M1(RR)=CW; props-out is the mirror.
  // The arrow runs over the front half of each disc, so the front pair points inward (props-in) or outward (props-out).
  const a = arrow();
  const prop = (cx: number, cy: number, cw: boolean) =>
    `<circle cx="${cx}" cy="${cy}" r="13" class="ln-prop"/><path d="${cw ? `M${cx - 12} ${cy - 3} A12.5 12.5 0 0 1 ${cx + 12} ${cy - 3}` : `M${cx + 12} ${cy - 3} A12.5 12.5 0 0 0 ${cx - 12} ${cy - 3}`}" class="ln-spin-arc" fill="none" marker-end="${a.url}"/>`;
  return `<svg class="ln-props-svg" viewBox="0 0 120 104" aria-hidden="true">${a.defs}
    <line class="ln-q-arm" x1="30" y1="26" x2="90" y2="78"/>
    <line class="ln-q-arm" x1="90" y1="26" x2="30" y2="78"/>
    <rect class="ln-q-body" x="51" y="34" width="18" height="36" rx="5"/>
    <polygon class="ln-front" points="60,22 54,32 66,32"/>
    ${prop(30, 26, !reversed)}
    ${prop(90, 26, reversed)}
    ${prop(30, 78, reversed)}
    ${prop(90, 78, !reversed)}
  </svg>`;
}

export function configVisualsHtml(reversed: boolean, smallAngle: number): string {
  const deg = Math.max(0, Math.min(180, Number.isFinite(smallAngle) ? smallAngle : 25));

  return `<section class="bf-panel wide ln-card ln-cfg" data-cfg-visuals>
    <div class="ln-cfg-grid">
      <div class="ln-cfg-props">
        <div class="ln-cfg-h">${escapeHtml(t('learn.config.propsTitle'))}</div>
        <div class="ln-props-pair">
          <div class="ln-prop-opt${!reversed ? ' on' : ''}" data-props-opt="in">
            ${propsQuadSvg(false)}
            <div>
              <b>${escapeHtml(t('learn.config.propsIn'))}${!reversed ? ` <em class="ln-tag">${escapeHtml(t('learn.config.active'))}</em>` : ''}</b>
              <p>${escapeHtml(t('learn.config.propsInDesc'))}</p>
            </div>
          </div>
          <div class="ln-prop-opt${reversed ? ' on' : ''}" data-props-opt="out">
            ${propsQuadSvg(true)}
            <div>
              <b>${escapeHtml(t('learn.config.propsOut'))}${reversed ? ` <em class="ln-tag">${escapeHtml(t('learn.config.active'))}</em>` : ''}</b>
              <p>${escapeHtml(t('learn.config.propsOutDesc'))}</p>
            </div>
          </div>
        </div>
      </div>
      <div class="ln-cfg-angle">
        <div class="ln-cfg-h">${escapeHtml(t('learn.config.angleTitle'))}</div>
        <div class="ln-angle-row">
          <svg class="ln-angle-svg" viewBox="0 0 140 84" aria-hidden="true">
            ${tiltSector(70, 44, 50, deg)}
            <line class="ln-grid" x1="10" y1="44" x2="130" y2="44" stroke-dasharray="3 3"/>
            ${quadSide(70, 44, Math.min(60, deg))}
            <text class="ln-angle-lbl mono" x="134" y="${deg >= 90 ? 14 : Math.max(12, 44 - Math.sin((deg * Math.PI) / 180) * 50 - 4).toFixed(0)}" text-anchor="end">${deg}°</text>
          </svg>
          <p>${escapeHtml(deg >= 180 ? t('learn.config.angleAny') : t('learn.config.angleDesc', { deg }))}</p>
        </div>
      </div>
    </div>
  </section>`;
}

/* ==========================================================================
 * 7. Ports UART TX <-> RX Crossover Diagram (Ports tab)
 * ========================================================================== */
export function uartWiringHtml(): string {
  return `<section class="bf-panel wide ln-card ln-uart">
    <div class="ln-uart-grid">
      <div class="ln-uart-copy">
        <span class="bf-legend">${escapeHtml(t('learn.ports.title'))}</span>
        <p class="ln-sub">${escapeHtml(t('learn.ports.desc'))}</p>
      </div>
      <svg class="ln-uart-svg" viewBox="0 0 360 92" aria-hidden="true">
        <!-- FC box -->
        <rect class="ln-pcb" x="10" y="12" width="112" height="68" rx="10"/>
        <text class="ln-pcb-t" x="66" y="30" text-anchor="middle">${escapeHtml(t('learn.ports.fc'))}</text>
        <circle class="ln-pad tx" cx="110" cy="46" r="5"/>
        <text class="ln-pad-lbl mono" x="98" y="50" text-anchor="end">TX</text>
        <circle class="ln-pad rx" cx="110" cy="66" r="5"/>
        <text class="ln-pad-lbl mono" x="98" y="70" text-anchor="end">RX</text>
        <!-- Device box -->
        <rect class="ln-pcb" x="238" y="12" width="112" height="68" rx="10"/>
        <text class="ln-pcb-t" x="294" y="30" text-anchor="middle">${escapeHtml(t('learn.ports.dev'))}</text>
        <circle class="ln-pad rx" cx="250" cy="46" r="5"/>
        <text class="ln-pad-lbl mono" x="262" y="50" text-anchor="start">TX</text>
        <circle class="ln-pad tx" cx="250" cy="66" r="5"/>
        <text class="ln-pad-lbl mono" x="262" y="70" text-anchor="start">RX</text>
        <!-- Crossed wires -->
        <path class="ln-wire tx" d="M115 46 C164 46, 196 66, 245 66" fill="none"/>
        <path class="ln-wire rx" d="M115 66 C164 66, 196 46, 245 46" fill="none"/>
      </svg>
    </div>
  </section>`;
}
