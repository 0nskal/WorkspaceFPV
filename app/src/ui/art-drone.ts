/**
 * Drone artwork: a top-down studio render of a typical 5" freestyle quad (true-X frame, 2207 motors, 3-blade props,
 * 30x30 stack, HD camera, digital VTX, ELRS receiver, XT60) with an SVG overlay in the same 1024x1024 space:
 * status rings on parts and a hover focus ring. Propellers stay stationary.
 * Front is up. Motor numbering is Betaflight's Quad X: M1 rear right, M2 front right, M3 rear left, M4 front left
 * (default spin: M1/M4 clockwise, props in).
 */
import droneImg from '../assets/img/drone-top.webp';

export type DronePart = 'fc' | 'esc' | 'rx' | 'motors' | 'battery' | 'camera' | 'vtx';
export type PartState = 'ok' | 'warn' | 'fail' | 'idle';

export const ART_W = 1024;
export const ART_H = 1024;

/** Motor centres on the render, BF order (index 0 = M1). */
export const MOTORS: Array<{ x: number; y: number; cw: boolean }> = [
  { x: 818, y: 795, cw: true },
  { x: 818, y: 240, cw: false },
  { x: 210, y: 795, cw: false },
  { x: 210, y: 240, cw: true },
];

/** Part centre and ring size on the render. */
export const ANCHORS: Record<DronePart, { x: number; y: number; r: number }> = {
  camera: { x: 513, y: 218, r: 52 },
  fc: { x: 513, y: 512, r: 92 },
  esc: { x: 592, y: 532, r: 60 },
  vtx: { x: 513, y: 692, r: 66 },
  rx: { x: 606, y: 728, r: 46 },
  battery: { x: 515, y: 905, r: 54 },
  motors: { x: 818, y: 240, r: 52 },
};

export interface DroneArtOptions {
  label: string;
  /** Per-part status ring; parts not listed are drawn plain. */
  states?: Partial<Record<DronePart, PartState>>;
  /** Extra SVG (callout lines) drawn into the overlay. */
  overlay?: string;
}

export function droneArt(opts: DroneArtOptions): string {
  const st = opts.states ?? {};
  const rings = (Object.keys(ANCHORS) as DronePart[])
    .map((p) => {
      const a = ANCHORS[p];
      const s = st[p];
      const motorRings = p === 'motors' ? MOTORS.map((m) => `<circle cx="${m.x}" cy="${m.y}" r="${a.r}"/>`).join('') : `<circle cx="${a.x}" cy="${a.y}" r="${a.r}"/>`;
      return `<g class="d-ring" data-part="${p}"${s && s !== 'idle' ? ` data-state="${s}"` : ''}>${motorRings}</g>`;
    })
    .join('');
  return `<div class="d-stage">
    <img class="d-img" src="${droneImg}" alt="" width="${ART_W}" height="${ART_H}" decoding="async" draggable="false" />
    <svg class="d-over" viewBox="0 0 ${ART_W} ${ART_H}" role="img" aria-label="${opts.label}">${rings}${opts.overlay ?? ''}</svg>
  </div>`;
}
