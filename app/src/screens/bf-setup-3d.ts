/**
 * Live 3D attitude model for the Setup tab: a detailed 5-inch freestyle quad matching
 * the Drone screen render (assets/img/drone-top.webp) — milled carbon X-truss top plate,
 * X-arms with braided motor wire sleeves & zip ties, purple stack rings, exposed FC/ESC
 * stack with gold pads, rear silver VTX heatsink, front FPV camera cage, yellow XT60 lead,
 * twin teal-tipped rear antennas, copper-winding brushless motors, and stationary
 * translucent teal 3-blade 5" propellers (propellers never spin).
 *
 * three.js is loaded on demand, only here. Telemetry arrives every ~100–150 ms; each frame
 * the model slerps smoothly towards the latest orientation. The render loop pauses when
 * the tab is hidden or unmounted.
 */
import type * as THREE_NS from 'three';

export interface AttitudeModel {
  /** Degrees, Betaflight convention: roll + = right side down, pitch + = nose up, heading 0-360. */
  set(roll: number, pitch: number, heading: number): void;
  destroy(): void;
}

const C = {
  ink: 0xdceff8,
  carbonDark: 0x1a1c20,
  metal: 0xc2c7ce,
  silver: 0xd6dce3,
  bell: 0x191b1f,
  copper: 0xc97032,
  gold: 0xd8a848,
  teal: 0x20b9be,
  tealDeep: 0x0a3b3e,
  purple: 0x873fd4,
  xt60: 0xf0b524,
  wireRed: 0xcf2b27,
  wireBlack: 0x16181c,
  board: 0x111419,
  tpu: 0x16181c,
};

/** 2x2 diagonal carbon-fiber twill diffuse + bump textures so plates catch light like real CF. */
function makeCarbonTextures(THREE: typeof THREE_NS): { map: THREE_NS.CanvasTexture; bump: THREE_NS.CanvasTexture } {
  const size = 128;
  const diff = document.createElement('canvas');
  diff.width = diff.height = size;
  const dx = diff.getContext('2d')!;

  const bump = document.createElement('canvas');
  bump.width = bump.height = size;
  const bx = bump.getContext('2d')!;

  const cell = 16; // 8x8 cells per tile -> 2x2 twill repeats cleanly
  dx.fillStyle = '#181a1e';
  dx.fillRect(0, 0, size, size);
  bx.fillStyle = '#555555';
  bx.fillRect(0, 0, size, size);

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      // 2x2 twill pattern: ((row + col) % 4) < 2 is warp (horizontal sheen), else weft (vertical sheen)
      const warp = (row + col) % 4 < 2;
      const x = col * cell;
      const y = row * cell;
      const dg = warp ? dx.createLinearGradient(x, y, x + cell, y) : dx.createLinearGradient(x, y, x, y + cell);
      if (warp) {
        dg.addColorStop(0, '#1e2126');
        dg.addColorStop(0.5, '#3b4048');
        dg.addColorStop(1, '#1c1e23');
      } else {
        dg.addColorStop(0, '#15171b');
        dg.addColorStop(0.5, '#2b2f36');
        dg.addColorStop(1, '#141619');
      }
      dx.fillStyle = dg;
      dx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);

      const bg = warp ? bx.createLinearGradient(x, y, x + cell, y) : bx.createLinearGradient(x, y, x, y + cell);
      bg.addColorStop(0, '#444444');
      bg.addColorStop(0.5, warp ? '#d0d0d0' : '#a8a8a8');
      bg.addColorStop(1, '#444444');
      bx.fillStyle = bg;
      bx.fillRect(x + 0.5, y + 0.5, cell - 1, cell - 1);
    }
  }

  const map = new THREE.CanvasTexture(diff);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(0.06, 0.06); // scaled for mm-space ExtrudeGeometry UVs
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(0.06, 0.06);

  return { map, bump: bumpMap };
}

/** Braided nylon mesh texture for the black motor-wire sleeves along each arm. */
function makeBraidTexture(THREE: typeof THREE_NS): THREE_NS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#121417';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#30343b';
  g.lineWidth = 3;
  for (let i = -64; i <= 128; i += 10) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + 64, 64);
    g.stroke();
    g.beginPath();
    g.moveTo(i + 64, 0);
    g.lineTo(i, 64);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Flight-controller PCB texture (black soldermask, MCU, pads, silkscreen traces). */
function makePcbTexture(THREE: typeof THREE_NS): THREE_NS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#111419';
  g.fillRect(0, 0, 256, 256);

  // subtle copper trace grid
  g.strokeStyle = '#1c222a';
  g.lineWidth = 2;
  for (let i = 20; i < 240; i += 14) {
    g.beginPath();
    g.moveTo(i, 16);
    g.lineTo(i, 240);
    g.stroke();
    g.beginPath();
    g.moveTo(16, i);
    g.lineTo(240, i);
    g.stroke();
  }

  // central STM32 MCU package
  g.fillStyle = '#1b1f25';
  g.fillRect(92, 92, 72, 72);
  g.strokeStyle = '#8b939e';
  g.lineWidth = 2;
  for (let i = 0; i < 10; i++) {
    const p = 98 + i * 6.5;
    g.beginPath();
    g.moveTo(p, 84);
    g.lineTo(p, 92);
    g.moveTo(p, 164);
    g.lineTo(p, 172);
    g.moveTo(84, p);
    g.lineTo(92, p);
    g.moveTo(164, p);
    g.lineTo(172, p);
    g.stroke();
  }

  // gold solder pads along left/right edges
  g.fillStyle = '#d4a64a';
  for (let i = 0; i < 8; i++) {
    const y = 34 + i * 26;
    g.fillRect(10, y, 16, 12);
    g.fillRect(230, y, 16, 12);
  }
  // small SMD resistors/caps
  g.fillStyle = '#7a6342';
  for (let i = 0; i < 6; i++) {
    g.fillRect(46 + i * 28, 42, 10, 5);
    g.fillRect(46 + i * 28, 208, 10, 5);
  }

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Lightweight procedural studio environment map so metals, carbon and translucent props get crisp highlights. */
function makeStudioEnv(THREE: typeof THREE_NS, renderer: THREE_NS.WebGLRenderer): THREE_NS.Texture {
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0b0e13);

  const panel = (w: number, h: number, color: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  };
  panel(18, 8, 0xffffff, -6, 14, 6);
  panel(14, 6, 0xd9ecff, 12, 10, -10);
  panel(16, 4, 0x99d8dc, 0, -10, 8);
  panel(10, 10, 0xffe8d6, -14, 4, -8);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  envScene.traverse((o) => {
    const mesh = o as THREE_NS.Mesh;
    mesh.geometry?.dispose();
    (mesh.material as THREE_NS.Material | undefined)?.dispose();
  });
  return rt.texture;
}

export async function mountAttitudeModel(host: HTMLElement): Promise<AttitudeModel | null> {
  // No WebGL (old GPU, disabled acceleration): the caller keeps the SVG drawing.
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) return null;

  let THREE: typeof THREE_NS;
  try {
    THREE = await import('three');
  } catch {
    return null;
  }
  if (!host.isConnected) return null;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  const canvas = renderer.domElement;
  canvas.className = 'bf-su-3d';
  canvas.setAttribute('aria-hidden', 'true');
  host.prepend(canvas);

  const scene = new THREE.Scene();
  const envTex = makeStudioEnv(THREE, renderer);
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(29, 2, 1, 4000);
  camera.position.set(-185, 265, -285);
  camera.lookAt(0, 4, 0);

  // studio lighting: overhead soft fill, crisp front-left key, cool rear rim
  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x0a0c10, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.3);
  key.position.set(-220, 420, 260);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xcfe8ff, 1.7);
  rim.position.set(260, 180, -340);
  scene.add(rim);
  const under = new THREE.DirectionalLight(0x5a7688, 0.55);
  under.position.set(0, -240, 120);
  scene.add(under);

  // ground: faint horizon reference rings (stationary while the quad tilts)
  const ground = new THREE.Group();
  for (const r of [145, 220, 295]) {
    const ringGeo = new THREE.RingGeometry(r - 0.6, r + 0.6, 96);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: C.ink, transparent: true, opacity: r === 145 ? 0.16 : 0.08, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ground.add(ring);
  }
  const cross = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-315, 0, 0),
    new THREE.Vector3(315, 0, 0),
    new THREE.Vector3(0, 0, -315),
    new THREE.Vector3(0, 0, 315),
  ]);
  ground.add(new THREE.LineSegments(cross, new THREE.LineBasicMaterial({ color: C.ink, transparent: true, opacity: 0.07 })));
  ground.position.y = -62;
  scene.add(ground);

  const quad = buildQuad(THREE);
  scene.add(quad);

  const disposables: Array<{ dispose(): void }> = [envTex];
  const seen = new Set<unknown>();
  const track = (d: { dispose(): void } | null | undefined) => {
    if (d && !seen.has(d)) {
      seen.add(d);
      disposables.push(d);
    }
  };
  scene.traverse((o) => {
    const m = o as THREE_NS.Mesh;
    track(m.geometry);
    const mat = m.material as THREE_NS.Material | THREE_NS.Material[] | undefined;
    const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
    for (const mt of mats) {
      track(mt);
      const std = mt as THREE_NS.MeshStandardMaterial;
      track(std.map);
      track(std.bumpMap);
    }
  });

  // orientation: target from telemetry, current eased towards it every frame
  const target = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const rad = THREE.MathUtils.degToRad;
  let hasTarget = false;

  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, Math.round(Math.min(380, Math.max(260, w * 0.34))));
    renderer.setSize(w, h, false);
    canvas.style.width = '100%';
    canvas.style.height = `${h}px`;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let raf = 0;
  let last = performance.now();
  let alive = true;
  const tick = (now: number) => {
    if (!alive) return;
    raf = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (hasTarget) {
      // exponential smoothing: frame-rate independent, settles in ~0.2 s, never overshoots
      const k = 1 - Math.exp(-dt / 0.07);
      quad.quaternion.slerp(target, k);
    }
    renderer.render(scene, camera);
  };
  const onVis = () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
    } else if (!raf && alive) {
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }
  };
  document.addEventListener('visibilitychange', onVis);
  raf = requestAnimationFrame(tick);

  return {
    set(roll, pitch, heading) {
      // same axes as the SVG model: roll about the nose axis, pitch about the lateral axis, heading about vertical
      euler.set(rad(-pitch), rad(-heading), rad(-roll), 'YXZ');
      target.setFromEuler(euler);
      if (!hasTarget) quad.quaternion.copy(target);
      hasTarget = true;
    },
    destroy() {
      alive = false;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVis);
      ro.disconnect();
      for (const d of disposables) d.dispose();
      renderer.dispose();
      canvas.remove();
    },
  };
}

/** Helper: add an X-truss cutout (4 triangular holes leaving a crisp diagonal X) to a 2D carbon plate shape. */
function addXCutout(THREE: typeof THREE_NS, shape: THREE_NS.Shape, z0: number, z1: number, hw: number, strut = 2.6): void {
  const zm = (z0 + z1) / 2;
  const hh = (z1 - z0) / 2;
  const pad = strut * 0.85;
  const tri = (pts: Array<[number, number]>) => {
    const p = new THREE.Path();
    p.moveTo(pts[0]![0], pts[0]![1]);
    for (let i = 1; i < pts.length; i++) p.lineTo(pts[i]![0], pts[i]![1]);
    p.closePath();
    shape.holes.push(p);
  };
  // left triangle
  tri([
    [-hw, z0 + pad],
    [-hw, z1 - pad],
    [-strut, zm],
  ]);
  // right triangle
  tri([
    [hw, z0 + pad],
    [strut, zm],
    [hw, z1 - pad],
  ]);
  // front (+z) triangle
  tri([
    [-hw + pad, z1],
    [hw - pad, z1],
    [0, zm + strut * (hh / hw)],
  ]);
  // rear (-z) triangle
  tri([
    [-hw + pad, z0],
    [0, zm - strut * (hh / hw)],
    [hw - pad, z0],
  ]);
}

/** Build the milled carbon top plate with the 3 signature X-truss cutouts from drone-top.webp. */
function buildTopPlateGeometry(THREE: typeof THREE_NS): THREE_NS.ExtrudeGeometry {
  // Shape coords: x = lateral, y = longitudinal (rotated to lie in XZ plane where +y -> -z or +z)
  // Using rotateX(Math.PI / 2): shape (x, y) -> 3D (x, 0, y)
  const s = new THREE.Shape();
  s.moveTo(-15, -72);
  s.lineTo(15, -72);
  s.quadraticCurveTo(18, -72, 18, -68);
  s.lineTo(17, -26);
  // slight waist around the 4 purple stack rings
  s.lineTo(19, -20);
  s.lineTo(19, 18);
  s.lineTo(16.5, 24);
  s.lineTo(16.5, 68);
  s.quadraticCurveTo(16.5, 73, 12.5, 73);
  s.lineTo(-12.5, 73);
  s.quadraticCurveTo(-16.5, 73, -16.5, 68);
  s.lineTo(-16.5, 24);
  s.lineTo(-19, 18);
  s.lineTo(-19, -20);
  s.lineTo(-17, -26);
  s.lineTo(-18, -68);
  s.quadraticCurveTo(-18, -72, -15, -72);

  // 3 X-truss cutouts: front (camera/stack bay), center (FC bay), rear (silver VTX heatsink bay)
  addXCutout(THREE, s, 28, 54, 10.5, 2.3);
  addXCutout(THREE, s, -22, 18, 11.2, 2.4);
  addXCutout(THREE, s, -58, -32, 10.5, 2.3);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 2.4,
    bevelEnabled: true,
    bevelThickness: 0.35,
    bevelSize: 0.35,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2); // extrudes downwards from y=0 to y=-2.4, shape +y -> +z (nose)
  return geo;
}

/** Build the bottom carbon plate (flared mid-section for arm clamping). */
function buildBottomPlateGeometry(THREE: typeof THREE_NS): THREE_NS.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-17, -70);
  s.lineTo(17, -70);
  s.lineTo(20, -34);
  s.lineTo(27, -20);
  s.lineTo(27, 20);
  s.lineTo(20, 34);
  s.lineTo(16, 72);
  s.lineTo(-16, 72);
  s.lineTo(-20, 34);
  s.lineTo(-27, 20);
  s.lineTo(-27, -20);
  s.lineTo(-20, -34);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 3.0,
    bevelEnabled: true,
    bevelThickness: 0.4,
    bevelSize: 0.4,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

/** Build one beveled carbon arm extending along +X from x=14 to motor center x=R with a rounded motor-guard tip. */
function buildArmGeometry(THREE: typeof THREE_NS, R: number): THREE_NS.ExtrudeGeometry {
  const s = new THREE.Shape();
  const guardR = 16.5;
  s.moveTo(14, -7.2);
  s.lineTo(R - 14, -6.4);
  s.quadraticCurveTo(R - 4, -7.5, R, -guardR);
  // rounded outer motor guard arc
  s.absarc(R, 0, guardR, -Math.PI / 2, Math.PI / 2, false);
  s.quadraticCurveTo(R - 4, 7.5, R - 14, 6.4);
  s.lineTo(14, 7.2);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 4.8,
    bevelEnabled: true,
    bevelThickness: 0.45,
    bevelSize: 0.45,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

/** Build a sculpted 5" freestyle propeller blade geometry (stationary airfoil with smooth sweep). */
function buildBladeGeometry(THREE: typeof THREE_NS): THREE_NS.ExtrudeGeometry {
  const b = new THREE.Shape();
  b.moveTo(4, -2.2);
  b.bezierCurveTo(18, -8.5, 42, -9.2, 60, -3.4);
  b.quadraticCurveTo(64.5, -0.4, 61.5, 2.8);
  b.bezierCurveTo(44, 6.8, 20, 6.2, 4, 2.4);
  b.closePath();

  const geo = new THREE.ExtrudeGeometry(b, {
    depth: 0.9,
    bevelEnabled: true,
    bevelThickness: 0.28,
    bevelSize: 0.25,
    bevelSegments: 2,
    curveSegments: 14,
  });
  geo.rotateX(Math.PI / 2);
  return geo;
}

/** Detailed 5" Freestyle Quad matching assets/img/drone-top.webp. Nose = +Z. Units ~ mm. */
function buildQuad(THREE: typeof THREE_NS): THREE_NS.Group {
  const g = new THREE.Group();

  const cf = makeCarbonTextures(THREE);
  const carbon = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: cf.map,
    bumpMap: cf.bump,
    bumpScale: 0.45,
    roughness: 0.42,
    metalness: 0.22,
  });
  const braidMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makeBraidTexture(THREE),
    roughness: 0.78,
    metalness: 0.08,
  });
  const pcbMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: makePcbTexture(THREE),
    roughness: 0.52,
    metalness: 0.18,
  });
  const escMat = new THREE.MeshStandardMaterial({ color: C.board, roughness: 0.55, metalness: 0.15 });
  const metal = new THREE.MeshStandardMaterial({ color: C.metal, roughness: 0.26, metalness: 0.9 });
  const silver = new THREE.MeshStandardMaterial({ color: C.silver, roughness: 0.24, metalness: 0.92 });
  const bellMat = new THREE.MeshStandardMaterial({ color: C.bell, roughness: 0.3, metalness: 0.78 });
  const copper = new THREE.MeshStandardMaterial({ color: C.copper, roughness: 0.32, metalness: 0.85 });
  const gold = new THREE.MeshStandardMaterial({ color: C.gold, roughness: 0.24, metalness: 0.92 });
  const purple = new THREE.MeshStandardMaterial({ color: C.purple, roughness: 0.28, metalness: 0.68 });
  const teal = new THREE.MeshStandardMaterial({ color: C.teal, roughness: 0.34, metalness: 0.08 });
  const tpu = new THREE.MeshStandardMaterial({ color: C.tpu, roughness: 0.82, metalness: 0.05 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x202328, roughness: 0.4, metalness: 0.75 });
  const whiteJst = new THREE.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.5, metalness: 0.02 });
  const xt60Mat = new THREE.MeshStandardMaterial({ color: C.xt60, roughness: 0.42, metalness: 0.05 });
  const wireRedMat = new THREE.MeshStandardMaterial({ color: C.wireRed, roughness: 0.55, metalness: 0.05 });
  const wireBlkMat = new THREE.MeshStandardMaterial({ color: C.wireBlack, roughness: 0.6, metalness: 0.05 });
  const lensGlass = new THREE.MeshPhysicalMaterial({
    color: 0x071018,
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const propMat = new THREE.MeshPhysicalMaterial({
    color: C.teal,
    emissive: C.tealDeep,
    emissiveIntensity: 0.28,
    roughness: 0.16,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    transparent: true,
    opacity: 0.82,
    side: THREE.DoubleSide,
  });

  const box = (w: number, h: number, d: number, mat: THREE_NS.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    return m;
  };
  const cyl = (rt: number, rb: number, h: number, mat: THREE_NS.Material, seg = 24) =>
    new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);

  // 1. Bottom & milled X-truss top plates (no battery on top, matching drone-top.webp)
  const botPlate = new THREE.Mesh(buildBottomPlateGeometry(THREE), carbon);
  botPlate.position.y = 0;
  g.add(botPlate);

  const topPlate = new THREE.Mesh(buildTopPlateGeometry(THREE), carbon);
  topPlate.position.y = 26.5;
  g.add(topPlate);

  // Frame standoffs & black M3 countersunk screws on top plate
  const standoffCoords: Array<[number, number]> = [
    [-12.5, 64],
    [12.5, 64],
    [-13.5, 23],
    [13.5, 23],
    [-13.5, -26],
    [13.5, -26],
    [-13.5, -66],
    [13.5, -66],
  ];
  for (const [sx, sz] of standoffCoords) {
    const post = cyl(2.2, 2.2, 24, darkMetal, 12);
    post.position.set(sx, 12.2, sz);
    g.add(post);
    const screw = cyl(2.4, 2.4, 1.1, darkMetal, 8);
    screw.position.set(sx, 27.1, sz);
    g.add(screw);
  }

  // 2. Four iconic purple anodized stack grommets/rings (visible flanking the FC)
  for (const [px, pz] of [
    [-16.2, 13],
    [16.2, 13],
    [-16.2, -16],
    [16.2, -16],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 1.45, 12, 24), purple);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(px, 21.5, pz);
    g.add(ring);
    const collar = cyl(3.1, 3.1, 18, purple, 16);
    collar.position.set(px, 11.5, pz);
    g.add(collar);
    const bolt = cyl(1.6, 1.6, 22, darkMetal, 10);
    bolt.position.set(px, 12.5, pz);
    g.add(bolt);
  }

  // 3. Exposed FC / ESC electronics stack + gold motor solder pads
  g.add(box(34, 3.2, 34, escMat, 0, 5.2, -1.5));
  // 6 gold motor solder pads on each side of the ESC
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const pz = -13 + i * 4.6;
      const pad = box(3.2, 1.0, 2.4, gold, sx * 16.4, 7.1, pz);
      g.add(pad);
    }
  }
  // Flight controller top PCB (visible through the center X-truss)
  const fc = box(31, 2.6, 31, pcbMat, 0, 13.8, -1.5);
  g.add(fc);
  // White JST connectors on FC front/back
  g.add(box(11, 3.2, 4.2, whiteJst, 0, 16.0, 12.5));
  g.add(box(11, 3.2, 4.2, whiteJst, 0, 16.0, -15.5));
  // Front-bay small receiver/board visible through front X-truss
  g.add(box(20, 4.5, 22, escMat, 0, 9.5, 40));

  // 4. Rear VTX with bright ribbed silver aluminum heatsink (visible through rear X-truss)
  g.add(box(26, 6.5, 24, darkMetal, 0, 7.5, -45));
  for (let i = 0; i < 7; i++) {
    const fx = -10.5 + i * 3.5;
    g.add(box(1.5, 5.5, 21, silver, fx, 13.2, -45));
  }
  // Rear white power pad header
  g.add(box(10, 3.2, 4.5, whiteJst, 0, 8.5, -66));
  // Electrolytic capacitor peeking out the rear-left
  const cap = cyl(3.4, 3.4, 13, darkMetal, 16);
  cap.rotation.x = Math.PI / 2;
  cap.rotation.z = 0.12;
  cap.position.set(-7.5, 7.5, -74);
  g.add(cap);
  const capTop = cyl(3.1, 3.1, 0.8, silver, 16);
  capTop.rotation.x = Math.PI / 2;
  capTop.position.set(-8.3, 7.5, -80.4);
  g.add(capTop);

  // 5. Four True-X carbon arms, braided wire sleeves, zip ties, brushless motors & stationary 3-blade teal props
  const R = 112;
  const armGeo = buildArmGeometry(THREE, R);
  const bladeGeo = buildBladeGeometry(THREE);
  const motors: Array<[number, number, number, number]> = [
    // [sx, sz, spinDir, staticPropAngle] — matched to the balanced resting pose in drone-top.webp
    [1, 1, -1, 0.55],
    [-1, 1, 1, -0.55],
    [1, -1, 1, 0.52],
    [-1, -1, -1, -0.52],
  ];

  for (const [sx, sz, dir, propPhase] of motors) {
    const ang = Math.atan2(sz, sx);
    const armGroup = new THREE.Group();
    armGroup.rotation.y = -ang;

    const arm = new THREE.Mesh(armGeo, carbon);
    arm.position.y = -0.2;
    armGroup.add(arm);

    // Braided black mesh motor-wire sleeve along top of arm
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(R - 36, 3.2, 6.8), braidMat);
    sleeve.position.set(R * 0.5 - 1, 1.8, 0);
    armGroup.add(sleeve);

    // Two black zip ties per arm holding the braided sleeve
    for (const tx of [36, 76]) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.4, 14.2), tpu);
      tie.position.set(tx, -0.4, 0);
      armGroup.add(tie);
    }
    g.add(armGroup);

    // Motor at (mx, mz)
    const mx = Math.cos(ang) * R;
    const mz = Math.sin(ang) * R;
    const motor = new THREE.Group();
    motor.position.set(mx, 0, mz);

    // Motor base plate & stator
    const base = cyl(13.2, 13.6, 2.6, darkMetal, 28);
    base.position.y = 1.3;
    motor.add(base);

    // Visible copper windings inside the bell
    const windings = cyl(12.3, 12.3, 7.6, copper, 28);
    windings.position.y = 8.4;
    motor.add(windings);

    // Outer gunmetal bell shell (hollow-looking rim + bottom ring)
    const bellWall = new THREE.Mesh(
      new THREE.CylinderGeometry(14.3, 14.3, 10.6, 32, 1, true),
      bellMat,
    );
    bellWall.position.y = 10.2;
    motor.add(bellWall);

    // Machined silver top rim + 6 radial spokes so copper windings shine through from above
    const topRim = new THREE.Mesh(new THREE.TorusGeometry(13.2, 1.35, 10, 32), silver);
    topRim.rotation.x = Math.PI / 2;
    topRim.position.y = 15.2;
    motor.add(topRim);

    const centerHub = cyl(4.6, 4.6, 2.2, silver, 20);
    centerHub.position.y = 15.2;
    motor.add(centerHub);

    for (let s = 0; s < 6; s++) {
      const spoke = box(10.5, 1.6, 2.1, silver, 0, 15.2, 0);
      const sa = (s * Math.PI) / 3;
      spoke.position.x = Math.cos(sa) * 7.8;
      spoke.position.z = Math.sin(sa) * 7.8;
      spoke.rotation.y = -sa;
      motor.add(spoke);
    }

    // Shaft + flange prop locknut
    const shaft = cyl(2.5, 2.5, 11, silver, 16);
    shaft.position.y = 20.5;
    motor.add(shaft);

    const nut = cyl(4.2, 4.8, 3.6, silver, 6);
    nut.position.y = 24.4;
    motor.add(nut);

    // Stationary 3-blade 5" translucent teal propeller (NO rotation animation)
    const prop = new THREE.Group();
    const hub = cyl(6.2, 6.6, 6.2, propMat, 22);
    prop.add(hub);
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(bladeGeo, propMat);
      b.rotation.y = (i * Math.PI * 2) / 3;
      b.rotation.x = 0.24 * dir;
      prop.add(b);
    }
    prop.position.y = 20.2;
    prop.rotation.y = ang + propPhase;
    motor.add(prop);

    g.add(motor);
  }

  // 6. Front FPV camera cage + matte-black micro camera (nose = +Z)
  for (const sx of [-1, 1]) {
    const plate = box(2.6, 24, 18, tpu, sx * 13.8, 13.5, 70);
    g.add(plate);
  }
  // Top TPU camera brow/hood
  g.add(box(30, 3.8, 14, tpu, 0, 26.2, 73));
  // Micro FPV camera body tilted up ~22 deg
  const camGroup = new THREE.Group();
  camGroup.position.set(0, 14.5, 71);
  camGroup.rotation.x = -0.36;
  camGroup.add(box(20, 19, 16, tpu, 0, 0, 0));
  const barrel = cyl(7.2, 7.6, 7.5, darkMetal, 24);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, 10.5);
  camGroup.add(barrel);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(5.8, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), lensGlass);
  glass.rotation.x = Math.PI / 2;
  glass.position.set(0, 0, 12.6);
  camGroup.add(glass);
  g.add(camGroup);

  // 7. Rear silicone battery pigtail (red + black) & yellow XT60 connector
  const redCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(3.6, 7.5, -64),
    new THREE.Vector3(4.0, 7.0, -78),
    new THREE.Vector3(3.8, 6.2, -92),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(redCurve, 12, 2.3, 10, false), wireRedMat));

  const blkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-3.6, 7.5, -64),
    new THREE.Vector3(-4.0, 7.0, -78),
    new THREE.Vector3(-3.8, 6.2, -92),
  ]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(blkCurve, 12, 2.3, 10, false), wireBlkMat));

  // Yellow XT60 housing
  g.add(box(15.6, 8.2, 13.5, xt60Mat, 0, 6.2, -98));
  g.add(box(13.6, 6.6, 3.2, xt60Mat, 0, 6.2, -105.5));
  // Brass bullet pins inside XT60
  for (const bx of [-3.6, 3.6]) {
    const pin = cyl(1.8, 1.8, 4.5, gold, 12);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(bx, 6.2, -106);
    g.add(pin);
  }

  // 8. Twin rear V-antennas with teal end-caps + side ELRS whip
  for (const sx of [-1, 1]) {
    const antCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(sx * 11, 10, -64),
      new THREE.Vector3(sx * 21, 7.5, -80),
      new THREE.Vector3(sx * 29, 5.5, -93),
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(antCurve, 10, 1.6, 8, false), tpu));

    const tip = cyl(3.1, 2.9, 11, teal, 14);
    tip.position.set(sx * 31.5, 4.9, -97);
    tip.rotation.x = Math.PI / 2 + 0.14;
    tip.rotation.z = sx * 0.56;
    g.add(tip);
  }
  // Thin rear ELRS whip antenna on the right-rear side
  const whip = cyl(0.7, 0.7, 36, darkMetal, 8);
  whip.position.set(-19, 10, -56);
  whip.rotation.x = Math.PI / 2 - 0.08;
  whip.rotation.z = 0.24;
  g.add(whip);
  const whipTip = cyl(0.65, 0.65, 16, silver, 8);
  whipTip.position.set(-23.5, 11.4, -74);
  whipTip.rotation.x = Math.PI / 2 - 0.08;
  whipTip.rotation.z = 0.24;
  g.add(whipTip);

  // Centre vertically around the frame body
  g.position.y = -12;
  const wrap = new THREE.Group();
  wrap.add(g);
  return wrap;
}
