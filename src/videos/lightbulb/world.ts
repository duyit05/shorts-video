// The inventor's night workshop: one long workbench that grows, left to right, from a torch to a tungsten bulb
// (Formula C: one set, staged props on word times). PBR world (no world ink), lit by a cold moon (the only shadowing
// directional light, as cardShade expects) and by the invention itself: one shadow-casting point light that sits on
// whichever light is the newest. Everything is a pure function of the frame (Remotion renders frames out of order).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { rng, fbm, woodTex } from "./tex";
import { T, ST, BENCH_Y, DOOR_X, SWITCH_X } from "./story";

// ---------------- helpers ----------------
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ease = (t: number) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
export const seg = (f: number, a: number, b: number) => ease((f - a) / (b - a));
const lin = (f: number, a: number, b: number) => clamp01((f - a) / (b - a));
/** deterministic flicker in -1..1 */
const fl = (f: number, s: number) => 0.55 * Math.sin(f * 0.83 + s) + 0.3 * Math.sin(f * 1.97 + s * 2.1) + 0.15 * Math.sin(f * 4.3 + s * 3.7);
/** an object that enters: hops in from behind the bench (z -0.45) over `d` frames, lands with a small bounce */
const hopIn = (f: number, f0: number, d = 10): { y: number; z: number; s: number } => {
  if (f < f0) return { y: 0, z: -0.45, s: 0 };
  const t = clamp01((f - f0) / d);
  const bounce = t < 1 ? 0 : Math.max(0, Math.sin((f - f0 - d) * 0.6) * Math.exp(-(f - f0 - d) * 0.25)) * 0.012;
  return { y: Math.sin(Math.PI * t) * 0.12 + bounce, z: -0.45 * (1 - ease(t)), s: 1 };
};
/** an object dropped from above: falls from `h` metres, lands with a squash bounce */
const dropIn = (f: number, f0: number, f1: number, h = 0.45): { y: number; s: number; vis: boolean } => {
  if (f < f0) return { y: h, s: 1, vis: false };
  const t = clamp01((f - f0) / (f1 - f0));
  const after = f - f1;
  const bounce = after > 0 ? Math.abs(Math.sin(after * 0.5)) * Math.exp(-after * 0.35) * 0.025 : 0;
  return { y: h * (1 - t * t) + bounce, s: 1, vis: true };
};
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};
const glowTex = canvasTex(128, 128, (g) => {
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.25, "rgba(255,255,255,0.45)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
}, false);
const smokeTex = canvasTex(128, 128, (g) => {
  for (let i = 0; i < 6; i++) {
    const x = 44 + 40 * Math.sin(i * 2.1), y = 54 + 26 * Math.cos(i * 1.7), r = g.createRadialGradient(x, y, 0, x, y, 40);
    r.addColorStop(0, "rgba(255,255,255,0.5)"); r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  }
}, false);
const plasterTex = (base: [number, number, number], seed: number) => canvasTex(512, 512, (g) => {
  const im = g.createImageData(512, 512);
  for (let y = 0; y < 512; y++) for (let x = 0; x < 512; x++) {
    const v = 0.9 + 0.12 * (fbm(x / 70, y / 70, 4, seed) - 0.5) + 0.05 * (fbm(x / 9, y / 9, 2, seed + 4) - 0.5);
    const i = 4 * (y * 512 + x);
    im.data[i] = base[0] * 255 * v; im.data[i + 1] = base[1] * 255 * v; im.data[i + 2] = base[2] * 255 * v; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
});
const nightTex = canvasTex(512, 640, (g) => {
  const gr = g.createLinearGradient(0, 0, 0, 640);
  gr.addColorStop(0, "#0b1431"); gr.addColorStop(0.7, "#1d2f63"); gr.addColorStop(1, "#33467a");
  g.fillStyle = gr; g.fillRect(0, 0, 512, 640);
  const r = rng(5);
  for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,250,230,${0.4 + r() * 0.6})`; g.fillRect(r() * 512, r() * 420, 2 + r() * 2, 2 + r() * 2); }
  const m = g.createRadialGradient(360, 150, 0, 360, 150, 110); m.addColorStop(0, "rgba(255,248,220,0.55)"); m.addColorStop(1, "rgba(255,248,220,0)");
  g.fillStyle = m; g.fillRect(0, 0, 512, 640);
  g.fillStyle = "#fff6dc"; g.beginPath(); g.arc(360, 150, 42, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#13204a"; // rooftops
  g.beginPath(); g.moveTo(0, 640); g.lineTo(0, 520); g.lineTo(90, 520); g.lineTo(120, 470); g.lineTo(150, 520); g.lineTo(260, 520); g.lineTo(260, 560); g.lineTo(400, 560); g.lineTo(430, 500); g.lineTo(512, 500); g.lineTo(512, 640); g.fill();
  g.fillStyle = "#f5c35a"; for (const [x, y] of [[30, 560], [60, 560], [300, 590], [450, 540]]) g.fillRect(x, y, 12, 16);
});
const clockTex = canvasTex(256, 256, (g) => {
  g.fillStyle = "#f4ead2"; g.beginPath(); g.arc(128, 128, 124, 0, Math.PI * 2); g.fill();
  g.strokeStyle = "#3a2a1c"; g.lineWidth = 10; g.stroke();
  g.fillStyle = "#3a2a1c";
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.arc(128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96, i % 3 ? 5 : 9, 0, Math.PI * 2); g.fill(); }
});

/** a teardrop of height h, radius r (flames, drips) */
const teardrop = (h: number, r: number) => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(r * Math.sin(Math.PI * Math.pow(t, 0.55)) * Math.pow(1 - t, 0.35) + 1e-4, t * h)); }
  return new THREE.LatheGeometry(pts, 20);
};
const lathe = (prof: [number, number][], seg = 40) => new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const hdr = (r: number, g: number, b: number) => new THREE.Color(r, g, b);
const additive = (c: THREE.Color, opacity = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true });

/** three-layer flame (outer orange, mid yellow, white core) + a glow sprite */
class Flame {
  g = new THREE.Group(); layers: THREE.Mesh[] = []; glow: THREE.Sprite;
  constructor(public h: number, public r: number, public seed: number) {
    const cols = [hdr(3.2, 0.9, 0.15), hdr(4, 2.6, 0.5), hdr(6, 5.5, 3.5)];
    cols.forEach((c, i) => { const m = new THREE.Mesh(teardrop(h * (1 - i * 0.22), r * (1 - i * 0.3)), additive(c, 0.75)); m.renderOrder = 5 + i; this.layers.push(m); this.g.add(m); });
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hdr(1.6, 0.7, 0.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.glow.scale.setScalar(h * 3); this.glow.position.y = h * 0.4; this.g.add(this.glow);
  }
  set(f: number, k: number) {
    this.g.visible = k > 0.01;
    const a = fl(f, this.seed), b = fl(f + 7, this.seed + 3);
    this.layers.forEach((m, i) => { m.scale.set(k * (1 + 0.08 * b), k * (1 + 0.18 * a - i * 0.04), k * (1 + 0.08 * b)); m.rotation.z = 0.12 * fl(f * 0.7, this.seed + i); });
    (this.glow.material as THREE.SpriteMaterial).opacity = 0.6 * k * (0.85 + 0.15 * a);
  }
}
/** rising smoke puffs from an emitter, active in [f0, f1] (puffs already in the air keep rising after f1) */
class Smoke {
  g = new THREE.Group(); puffs: THREE.Sprite[] = [];
  constructor(n: number, public dark = 0.35, public seed = 1) {
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, color: new THREE.Color(dark, dark, dark * 1.05), transparent: true, depthWrite: false }));
      this.puffs.push(s); this.g.add(s);
    }
  }
  set(f: number, f0: number, f1: number, rate = 5, life = 70, size = 0.12) {
    const r = rng(this.seed);
    this.puffs.forEach((p, i) => {
      const jx = r() - 0.5, jz = r() - 0.5;
      // puff i is born at the latest f0 + i*rate + k*n*rate <= f, while the emitter runs
      const period = this.puffs.length * rate;
      let born = f0 + i * rate; if (f - born > life) born += Math.floor((f - born) / period) * period;
      const age = f - born;
      const alive = age >= 0 && age < life && born <= f1;
      p.visible = alive;
      if (!alive) return;
      const t = age / life;
      p.position.set(jx * 0.03 + Math.sin(age * 0.07 + i) * 0.03 * t, 0.02 + age * 0.0045, jz * 0.03);
      p.scale.setScalar(size * (0.4 + 1.6 * t));
      (p.material as THREE.SpriteMaterial).opacity = 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.3)) * (1 - t);
      (p.material as THREE.SpriteMaterial).rotation = i + age * 0.01;
    });
  }
}
/** a burst of sparks at frame f0 from the group's origin (ballistic, fading) */
class Sparks {
  pts: THREE.Points; n: number; vel: THREE.Vector3[] = [];
  constructor(n: number, seed: number, col = hdr(5, 2.6, 0.6)) {
    this.n = n; const r = rng(seed);
    for (let i = 0; i < n; i++) this.vel.push(V((r() - 0.5) * 0.02, 0.006 + r() * 0.02, (r() - 0.5) * 0.02));
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size: 0.006, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.pts.frustumCulled = false;
  }
  set(f: number, f0: number, life = 24) {
    const age = f - f0;
    this.pts.visible = age >= 0 && age < life;
    if (!this.pts.visible) return;
    const a = this.pts.geometry.attributes.position as THREE.BufferAttribute;
    this.vel.forEach((v, i) => a.setXYZ(i, v.x * age, v.y * age - 0.0009 * age * age, v.z * age));
    a.needsUpdate = true;
    (this.pts.material as THREE.PointsMaterial).opacity = 1 - age / life;
  }
}

/** a thin glowing filament along a curve; emissive strength drives the bloom */
const filamentMat = () => new THREE.MeshStandardMaterial({ color: "#1c1512", roughness: 0.6, emissive: new THREE.Color(1, 0.45, 0.12), emissiveIntensity: 0 });
const tube = (pts: THREE.Vector3[], r: number, mat: THREE.Material, n = 24) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, r, 8), mat);

// ---------------- the world ----------------
export class World {
  root = new THREE.Group();
  moon: THREE.DirectionalLight; hemi: THREE.HemisphereLight; inv: THREE.PointLight; pendLight: THREE.PointLight;
  scene: THREE.Scene;
  // stations
  torch = new THREE.Group(); torchFlame: Flame; torchSmoke: Smoke; drips: THREE.Mesh[] = [];
  curtainL!: THREE.Mesh; curtainFlames: Flame[] = []; curtainSmoke: Smoke; curtainCol!: THREE.BufferAttribute; curtainBase!: Float32Array; curtainChar = -1;
  arc = new THREE.Group(); rods: THREE.Mesh[] = []; arcCore: THREE.Mesh; arcGlow: THREE.Sprite; arcSparks: Sparks;
  thread = new THREE.Group(); fil: THREE.Mesh; filHalves: THREE.Mesh[] = []; threadSparks: Sparks; threadFlash: THREE.Sprite;
  dome: THREE.Mesh; domeMat: THREE.MeshStandardMaterial; pump = new THREE.Group(); pumpRod!: THREE.Group; air!: THREE.InstancedMesh; airSeeds: number[][] = [];
  oven = new THREE.Group(); ovenGlow!: THREE.MeshBasicMaterial; bambooStrip!: THREE.Mesh; bambooMat!: THREE.MeshStandardMaterial;
  bulb1 = new THREE.Group(); bulb1Glass!: THREE.MeshStandardMaterial; bulb1Fil!: THREE.Mesh; bulb1Halves: THREE.Mesh[] = []; bulb1Sparks: Sparks; dial!: THREE.Mesh;
  tung = new THREE.Group(); tungGlass!: THREE.MeshStandardMaterial; tungFil!: THREE.Mesh; tungGlow!: THREE.Sprite;
  clockBig!: THREE.Mesh; clockSmall!: THREE.Mesh;
  door!: THREE.Group; toggle!: THREE.Mesh; pendant = new THREE.Group(); pendGlass!: THREE.MeshStandardMaterial; pendGlow!: THREE.Sprite;

  constructor(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.scene = scene;
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
    scene.environmentIntensity = 0.25;
    scene.background = new THREE.Color("#0c0f1c");

    // ---- lights ----
    this.moon = new THREE.DirectionalLight(new THREE.Color(0.55, 0.66, 1.0), 0.55);
    this.moon.position.set(-3.5, 5, 4); this.moon.target.position.set(0, 0.8, -0.6);
    this.moon.castShadow = true;
    const sc = this.moon.shadow.camera as THREE.OrthographicCamera;
    sc.left = -5; sc.right = 5; sc.top = 5; sc.bottom = -5; sc.near = 0.5; sc.far = 20;
    this.moon.shadow.mapSize.set(2048, 2048); this.moon.shadow.bias = -0.0004; this.moon.shadow.normalBias = 0.02; this.moon.shadow.radius = 4;
    this.root.add(this.moon, this.moon.target);
    this.hemi = new THREE.HemisphereLight(new THREE.Color(0.35, 0.42, 0.7), new THREE.Color(0.12, 0.08, 0.06), 0.35);
    this.root.add(this.hemi);
    this.inv = new THREE.PointLight(new THREE.Color(1, 0.6, 0.3), 0, 0, 2);
    this.inv.castShadow = true; this.inv.shadow.mapSize.set(1024, 1024); this.inv.shadow.camera.near = 0.03; this.inv.shadow.bias = -0.002; this.inv.shadow.radius = 3;
    this.root.add(this.inv);
    this.pendLight = new THREE.PointLight(new THREE.Color(1, 0.78, 0.5), 0, 0, 2);
    this.root.add(this.pendLight);

    // ---- room ----
    const floorTex = woodTex([150, 100, 66], 6, 3); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(4, 4);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.8 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0.4, 0, 0.5); floor.receiveShadow = true; this.root.add(floor);
    const wallMat = new THREE.MeshStandardMaterial({ map: plasterTex([0.74, 0.66, 0.55], 7), roughness: 0.95 });
    const wall = (w: number, h: number, x: number, z: number, ry: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); m.position.set(x, h / 2, z); m.rotation.y = ry; m.receiveShadow = true; this.root.add(m); return m; };
    // back wall with a window hole (x -1.95..-0.85, y 1.25..2.3) and a door hole (DOOR_X +-0.43, y 0..2.1)
    const BZ = -1.5, WIN = [-1.95, -0.85, 1.25, 2.3], DH = 2.1, DW = 0.86;
    const pieces: [number, number, number, number][] = [ // x0, x1, y0, y1
      [-3, WIN[0], 0, 4.2], [WIN[0], WIN[1], 0, WIN[2]], [WIN[0], WIN[1], WIN[3], 4.2], [WIN[1], DOOR_X - DW / 2, 0, 4.2],
      [DOOR_X - DW / 2, DOOR_X + DW / 2, DH, 4.2], [DOOR_X + DW / 2, 4, 0, 4.2]];
    for (const [x0, x1, y0, y1] of pieces) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), wallMat); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, BZ); m.receiveShadow = true; this.root.add(m); }
    wall(5, 4.2, -3, -0.9, Math.PI / 2); wall(5, 4.2, 4, -0.9, -Math.PI / 2);
    // skirting board + a dado rail (scale cues)
    const trim = new THREE.MeshStandardMaterial({ color: "#5b3b26", roughness: 0.6 });
    for (const [y, h] of [[0.06, 0.12], [0.95, 0.04]] as const) { const b = new THREE.Mesh(new THREE.BoxGeometry(7, h, 0.03), trim); b.position.set(0.5, y, BZ + 0.015); this.root.add(b); }
    // window: night picture behind, frame, sill, cross bars
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.35), new THREE.MeshBasicMaterial({ map: nightTex, toneMapped: true }));
    sky.position.set((WIN[0] + WIN[1]) / 2, (WIN[2] + WIN[3]) / 2, BZ - 0.25); this.root.add(sky);
    const frameM = new THREE.MeshStandardMaterial({ color: "#e8dcc2", roughness: 0.5 });
    const fbar = (w: number, h: number, x: number, y: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.06), frameM); b.position.set(x, y, BZ); b.castShadow = true; this.root.add(b); };
    const wcx = (WIN[0] + WIN[1]) / 2, wcy = (WIN[2] + WIN[3]) / 2, ww = WIN[1] - WIN[0], wh = WIN[3] - WIN[2];
    fbar(ww + 0.1, 0.06, wcx, WIN[2]); fbar(ww + 0.1, 0.06, wcx, WIN[3]); fbar(0.06, wh, WIN[0], wcy); fbar(0.06, wh, WIN[1], wcy); fbar(0.035, wh, wcx, wcy); fbar(ww, 0.035, wcx, wcy);
    const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.2, 0.04, 0.16), frameM); sill.position.set(wcx, WIN[2] - 0.04, BZ + 0.07); this.root.add(sill);
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), new THREE.MeshStandardMaterial({ color: "#9fb4d8", transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false }));
    pane.position.set(wcx, wcy, BZ - 0.01); this.root.add(pane);
    // curtains: folded cloth with vertex colours (the left one chars after the fire)
    const curtain = (x: number, seed: number) => {
      const g = new THREE.PlaneGeometry(0.42, 1.55, 24, 30), p = g.attributes.position as THREE.BufferAttribute, cols = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        const u = p.getX(i), v = p.getY(i);
        p.setZ(i, 0.025 * Math.sin(u * 46 + seed) + 0.01 * Math.sin(u * 97));
        p.setX(i, u * (0.85 + 0.15 * (0.5 - v / 1.55)));
        const k = 0.85 + 0.15 * Math.sin(u * 46 + seed + 1.2);
        cols[i * 3] = 0.62 * k; cols[i * 3 + 1] = 0.16 * k; cols[i * 3 + 2] = 0.15 * k;
      }
      g.computeVertexNormals(); g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }));
      m.position.set(x, 1.72, BZ + 0.1); m.castShadow = true; m.receiveShadow = true; this.root.add(m);
      return m;
    };
    this.curtainL = curtain(WIN[0] - 0.08, 1); curtain(WIN[1] + 0.08, 4);
    this.curtainCol = this.curtainL.geometry.attributes.color as THREE.BufferAttribute;
    this.curtainBase = (this.curtainCol.array as Float32Array).slice();
    const rodC = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.7, 10), new THREE.MeshStandardMaterial({ color: "#3b2a1e", metalness: 0.4, roughness: 0.5 }));
    rodC.rotation.z = Math.PI / 2; rodC.position.set(wcx, 2.5, BZ + 0.1); this.root.add(rodC);
    for (let i = 0; i < 9; i++) { // flames climbing the left curtain from the hem
      const fl = new Flame(0.26 + 0.06 * (i % 3), 0.07, 20 + i);
      fl.g.position.set(WIN[0] - 0.26 + (i % 5) * 0.09, 0.96 + Math.floor(i / 5) * 0.22 + (i % 2) * 0.05, BZ + 0.17);
      this.curtainFlames.push(fl); this.root.add(fl.g);
    }
    this.curtainSmoke = new Smoke(18, 0.22, 9); this.curtainSmoke.g.position.set(WIN[0] - 0.1, 1.15, BZ + 0.2); this.root.add(this.curtainSmoke.g);

    // door (hinged on its left edge) + light switch + wall clock + shelf
    this.door = new THREE.Group(); this.door.position.set(DOOR_X - DW / 2, 0, BZ);
    const doorM = new THREE.MeshStandardMaterial({ color: "#6b4126", roughness: 0.7 });
    const leaf = new THREE.Mesh(new RoundedBoxGeometry(DW - 0.02, DH - 0.01, 0.045, 2, 0.01), doorM); leaf.position.set(DW / 2, DH / 2, 0); leaf.castShadow = true; this.door.add(leaf);
    for (const y of [0.55, 1.45]) { const pnl = new THREE.Mesh(new RoundedBoxGeometry(0.6, 0.6, 0.02, 2, 0.008), new THREE.MeshStandardMaterial({ color: "#5a3520", roughness: 0.7 })); pnl.position.set(DW / 2, y, 0.03); this.door.add(pnl); }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), new THREE.MeshStandardMaterial({ color: "#d9b25a", metalness: 0.9, roughness: 0.3 })); knob.position.set(DW - 0.1, 1.0, 0.05); this.door.add(knob);
    this.root.add(this.door);
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(DW, DH), new THREE.MeshBasicMaterial({ color: "#05060a" })); dark.position.set(DOOR_X, DH / 2, BZ - 0.6); this.root.add(dark);
    const plate = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.12, 0.015, 2, 0.004), new THREE.MeshStandardMaterial({ color: "#efe6d2", roughness: 0.4 }));
    plate.position.set(SWITCH_X, 1.25, BZ + 0.008); this.root.add(plate);
    this.toggle = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.04, 0.02), new THREE.MeshStandardMaterial({ color: "#3a2c22", roughness: 0.4 }));
    this.toggle.geometry.translate(0, 0.015, 0.01); this.toggle.position.set(SWITCH_X, 1.25, BZ + 0.016); this.root.add(this.toggle);
    const clock = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 40), [new THREE.MeshStandardMaterial({ color: "#6a4127" }), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.5 }), new THREE.MeshStandardMaterial({ color: "#6a4127" })]);
    clock.rotation.x = Math.PI / 2; clock.position.set(1.08, 1.5, BZ + 0.02); this.root.add(clock);
    const handM = new THREE.MeshStandardMaterial({ color: "#2a1d14" });
    this.clockBig = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.115, 0.004), handM); this.clockBig.geometry.translate(0, 0.05, 0);
    this.clockSmall = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.075, 0.004), handM); this.clockSmall.geometry.translate(0, 0.03, 0);
    for (const h of [this.clockBig, this.clockSmall]) { h.position.set(1.08, 1.5, BZ + 0.04); this.root.add(h); }
    const shelfM = new THREE.MeshStandardMaterial({ color: "#5e3d27", roughness: 0.7 });
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.035, 0.22), shelfM); shelf.position.set(0.0, 1.95, BZ + 0.11); shelf.castShadow = true; this.root.add(shelf);
    const r = rng(17);
    for (let i = 0, x = -0.55; i < 11 && x < 0.5; i++) { // books and jars on the shelf
      const jar = r() < 0.3, w = jar ? 0.07 : 0.03 + r() * 0.03, h = jar ? 0.11 : 0.17 + r() * 0.09;
      const m = jar ? new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2, h, 16), new THREE.MeshStandardMaterial({ color: "#8fb39a", transparent: true, opacity: 0.6, roughness: 0.1 }))
        : new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.15), new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(r(), 0.45, 0.3 + r() * 0.15), roughness: 0.8 }));
      m.position.set(x + w / 2, 1.97 + h / 2, BZ + 0.12); if (!jar) m.rotation.z = (r() - 0.5) * 0.08; m.castShadow = true; this.root.add(m); x += w + 0.008;
    }

    // ---- workbench ----
    const bTex = woodTex([196, 140, 92], 5, 8);
    const benchM = new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.75 });
    const top = new THREE.Mesh(new RoundedBoxGeometry(4.0, 0.07, 0.8, 2, 0.015), benchM); top.position.set(0, BENCH_Y - 0.035, 0); top.castShadow = top.receiveShadow = true; this.root.add(top);
    for (const x of [-1.9, 1.9]) for (const z of [-0.32, 0.32]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.07, BENCH_Y - 0.07, 0.07), benchM); l.position.set(x, (BENCH_Y - 0.07) / 2, z); l.castShadow = true; this.root.add(l); }
    const front = new THREE.Mesh(new THREE.BoxGeometry(3.9, BENCH_Y - 0.12, 0.03), new THREE.MeshStandardMaterial({ map: bTex, roughness: 0.8, color: "#b9a08a" })); front.position.set(0, (BENCH_Y - 0.12) / 2 + 0.05, 0.37); front.receiveShadow = true; this.root.add(front);
    for (const x of [-1.3, 0, 1.3]) { const dr = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.28, 0.02, 2, 0.006), benchM); dr.position.set(x, BENCH_Y - 0.26, 0.39); this.root.add(dr); const kb = new THREE.Mesh(new THREE.SphereGeometry(0.018, 12, 10), new THREE.MeshStandardMaterial({ color: "#d9b25a", metalness: 0.9, roughness: 0.3 })); kb.position.set(x, BENCH_Y - 0.26, 0.41); this.root.add(kb); }
    // bench clutter (density from the start): papers, a spool of wire, a hammer, a notebook
    const paper = new THREE.MeshStandardMaterial({ color: "#efe3c6", roughness: 0.9 });
    for (const [x, z, a] of [[-1.15, 0.18, 0.3], [0.42, 0.22, -0.4], [1.2, 0.2, 0.2], [-0.35, 0.25, 0.1]] as const) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.003, 0.22), paper); p.position.set(x, BENCH_Y + 0.002, z); p.rotation.y = a; p.receiveShadow = true; this.root.add(p); }
    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 20), new THREE.MeshStandardMaterial({ color: "#b8693a", metalness: 0.8, roughness: 0.35 }));
    spool.position.set(-0.4, BENCH_Y + 0.025, -0.2); spool.castShadow = true; this.root.add(spool);
    const hammer = new THREE.Group();
    const hh = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.09), new THREE.MeshStandardMaterial({ color: "#555a60", metalness: 0.8, roughness: 0.4 })); hh.position.set(0, 0.015, 0);
    const hs = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.2, 8), new THREE.MeshStandardMaterial({ color: "#8a5a33" })); hs.rotation.z = Math.PI / 2; hs.position.set(0.1, 0.012, 0);
    hammer.add(hh, hs); hammer.position.set(1.05, BENCH_Y, 0.15); hammer.rotation.y = 0.5; this.root.add(hammer);

    // ---- station 1: the torch ----
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.05, 16), new THREE.MeshStandardMaterial({ color: "#4a3426", roughness: 0.8 }));
    holder.position.y = 0.025; holder.castShadow = true;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.3, 10), new THREE.MeshStandardMaterial({ color: "#6b4a2e", roughness: 0.9 }));
    stick.position.y = 0.17; stick.castShadow = true;
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.05, 10), new THREE.MeshStandardMaterial({ color: "#2a1d16", roughness: 1 }));
    wrap.position.y = 0.3;
    this.torchFlame = new Flame(0.11, 0.028, 2); this.torchFlame.g.position.y = 0.32;
    this.torchSmoke = new Smoke(16, 0.3, 3); this.torchSmoke.g.position.y = 0.38;
    this.torch.add(holder, stick, wrap, this.torchFlame.g, this.torchSmoke.g);
    for (let i = 0; i < 3; i++) { const d = new THREE.Mesh(teardrop(0.014, 0.005), new THREE.MeshStandardMaterial({ color: "#3a1c0c", emissive: new THREE.Color(1, 0.4, 0.1), emissiveIntensity: 2 })); d.rotation.x = Math.PI; this.drips.push(d); this.torch.add(d); }
    this.torch.position.set(ST.torch, BENCH_Y, 0); this.root.add(this.torch);

    // ---- station 2: the arc lamp (battery of jars + two charcoal rods in a V) ----
    const jarM = new THREE.MeshStandardMaterial({ color: "#7fa892", transparent: true, opacity: 0.55, roughness: 0.15 });
    const capM = new THREE.MeshStandardMaterial({ color: "#b8693a", metalness: 0.85, roughness: 0.35 });
    for (let i = 0; i < 3; i++) {
      const j = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.09, 18), jarM); j.position.set(-0.2 + i * 0.065, 0.045, -0.08); j.castShadow = true;
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 18), capM); c.position.set(-0.2 + i * 0.065, 0.095, -0.08);
      this.arc.add(j, c);
    }
    const base = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.025, 0.08, 2, 0.006), new THREE.MeshStandardMaterial({ color: "#3a2a1e", roughness: 0.7 })); base.position.set(0, 0.0125, 0); base.castShadow = true; this.arc.add(base);
    const rodM = new THREE.MeshStandardMaterial({ color: "#1b1b1d", roughness: 0.85 });
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.08, 8), capM); post.position.set(s * 0.07, 0.065, 0); this.arc.add(post);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 1, 10), rodM); rod.castShadow = true; this.rods.push(rod); this.arc.add(rod);
    }
    this.arc.add(tube([V(-0.2, 0.1, -0.08), V(-0.16, 0.16, -0.04), V(-0.07, 0.1, 0)], 0.002, capM));
    this.arc.add(tube([V(-0.07, 0.1, -0.08), V(0.02, 0.15, -0.07), V(0.07, 0.1, 0)], 0.002, capM));
    this.arcCore = new THREE.Mesh(new THREE.SphereGeometry(0.008, 12, 10), additive(hdr(9, 9, 12))); this.arc.add(this.arcCore);
    this.arcGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hdr(2.2, 2.4, 3.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); this.arc.add(this.arcGlow);
    this.arcSparks = new Sparks(40, 11, hdr(6, 6, 8)); this.arc.add(this.arcSparks.pts);
    this.arc.position.set(ST.arc, BENCH_Y, 0); this.root.add(this.arc);

    // ---- station 3: the carbon thread, the bell jar, the pump ----
    const tBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.115, 0.025, 32), new THREE.MeshStandardMaterial({ color: "#4a3122", roughness: 0.6 }));
    tBase.position.y = 0.0125; tBase.castShadow = tBase.receiveShadow = true; this.thread.add(tBase);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.12, 8), capM); p.position.set(s * 0.035, 0.085, 0); p.castShadow = true; this.thread.add(p); }
    const filPts = [V(-0.035, 0.145, 0), V(-0.015, 0.125, 0), V(0, 0.12, 0), V(0.015, 0.125, 0), V(0.035, 0.145, 0)];
    this.fil = tube(filPts, 0.0022, filamentMat()); this.thread.add(this.fil);
    for (const s of [-1, 1]) { const h = tube([V(s * 0.035, 0.145, 0), V(s * 0.03, 0.125, 0.004), V(s * 0.028, 0.105, 0.006)], 0.0022, new THREE.MeshStandardMaterial({ color: "#1c1512" })); h.visible = false; this.filHalves.push(h); this.thread.add(h); }
    this.threadSparks = new Sparks(36, 21); this.threadSparks.pts.position.set(0, 0.125, 0); this.thread.add(this.threadSparks.pts);
    this.threadFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hdr(4, 2.5, 1.2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.threadFlash.position.set(0, 0.125, 0); this.thread.add(this.threadFlash);
    this.domeMat = new THREE.MeshStandardMaterial({ color: "#e6f0ff", transparent: true, opacity: 0.2, roughness: 0.04, metalness: 0, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.5 });
    this.dome = new THREE.Mesh(lathe([[0.001, 0.235], [0.03, 0.233], [0.06, 0.222], [0.082, 0.2], [0.092, 0.17], [0.094, 0.12], [0.094, 0.0]]), this.domeMat);
    const domeKnob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), new THREE.MeshStandardMaterial({ color: "#e6f0ff", transparent: true, opacity: 0.5, roughness: 0.05 })); domeKnob.position.y = 0.245; this.dome.add(domeKnob);
    this.dome.position.y = 0.025; this.dome.renderOrder = 10; this.thread.add(this.dome);
    // air dots inside the jar (pumped out through the tube on the right)
    this.air = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0045, 8, 6), new THREE.MeshStandardMaterial({ color: "#bfe4ff", emissive: new THREE.Color(0.35, 0.6, 0.9), emissiveIntensity: 0.8, roughness: 0.3 }), 40);
    const ar = rng(31);
    for (let i = 0; i < 40; i++) this.airSeeds.push([ar() * 2 - 1, ar(), ar() * 2 - 1, ar() * 6.28, ar()]);
    this.air.frustumCulled = false; this.thread.add(this.air);
    const pBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 16), capM); pBody.position.set(0.21, 0.08, -0.02); pBody.castShadow = true;
    this.pumpRod = new THREE.Group();
    const pr = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.12, 8), new THREE.MeshStandardMaterial({ color: "#9aa0a6", metalness: 0.9, roughness: 0.3 })); pr.position.y = 0.06;
    const ph = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.09, 8), new THREE.MeshStandardMaterial({ color: "#6b4126" })); ph.rotation.z = Math.PI / 2; ph.position.y = 0.12;
    this.pumpRod.add(pr, ph); this.pumpRod.position.set(0.21, 0.15, -0.02);
    const pTube = tube([V(0.21, 0.02, -0.02), V(0.16, 0.012, 0.0), V(0.1, 0.012, 0.0), V(0.07, 0.03, 0.0)], 0.005, new THREE.MeshStandardMaterial({ color: "#7a2e1e", roughness: 0.6 }));
    this.pump.add(pBody, this.pumpRod, pTube); this.thread.add(this.pump);
    this.thread.position.set(ST.thread, BENCH_Y, 0); this.root.add(this.thread);

    // ---- station 4: the oven, the bamboo, the first real bulb ----
    const iron = new THREE.MeshStandardMaterial({ color: "#2b2b2f", metalness: 0.6, roughness: 0.55 });
    const ob = new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.14, 0.15, 2, 0.01), iron); ob.position.set(0, 0.07, 0); ob.castShadow = true;
    this.ovenGlow = new THREE.MeshBasicMaterial({ color: hdr(0.2, 0.06, 0.02) });
    const ow = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.05), this.ovenGlow); ow.position.set(0, 0.07, 0.0765);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 10), iron); pipe.position.set(-0.05, 0.2, -0.04);
    this.bambooMat = new THREE.MeshStandardMaterial({ color: "#8fae4a", roughness: 0.6 });
    this.bambooStrip = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 10), this.bambooMat); this.bambooStrip.rotation.z = Math.PI / 2;
    for (const x of [-0.035, 0.02]) { const n = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.002, 6, 12), this.bambooMat); n.rotation.y = Math.PI / 2; n.position.y = x; this.bambooStrip.add(n); }
    this.oven.add(ob, ow, pipe, this.bambooStrip);
    this.oven.position.set(ST.bamboo - 0.06, BENCH_Y, 0); this.root.add(this.oven);
    // bulb 1 on a socket stand with a dial
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.05, 20), new THREE.MeshStandardMaterial({ color: "#3d2a1e", roughness: 0.6 })); stand.position.y = 0.025; stand.castShadow = true;
    this.dial = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 16), capM); this.dial.rotation.x = Math.PI / 2; this.dial.position.set(0, 0.025, 0.05);
    const ptr = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.012, 0.004), new THREE.MeshStandardMaterial({ color: "#f4ead2" })); ptr.position.set(0, 0.006, 0.007); this.dial.add(ptr);
    const brass = new THREE.MeshStandardMaterial({ color: "#c9a24a", metalness: 0.9, roughness: 0.3 });
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.035, 18), brass); sock.position.y = 0.0675;
    this.bulb1Glass = new THREE.MeshStandardMaterial({ color: "#eef4ff", transparent: true, opacity: 0.22, roughness: 0.03, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.5, emissive: new THREE.Color(1, 0.6, 0.25), emissiveIntensity: 0 });
    const glass1 = new THREE.Mesh(lathe([[0.001, 0.17], [0.03, 0.166], [0.052, 0.15], [0.06, 0.125], [0.056, 0.095], [0.038, 0.06], [0.024, 0.04], [0.02, 0.0]]), this.bulb1Glass);
    glass1.position.y = 0.085; glass1.renderOrder = 10;
    this.bulb1Fil = tube([V(-0.012, 0.13, 0), V(-0.016, 0.17, 0), V(0, 0.19, 0), V(0.016, 0.17, 0), V(0.012, 0.13, 0)], 0.0018, filamentMat());
    for (const s of [-1, 1]) { const h = tube([V(s * 0.012, 0.13, 0), V(s * 0.016, 0.15, 0.003), V(s * 0.02, 0.135, 0.006)], 0.0018, new THREE.MeshStandardMaterial({ color: "#1c1512" })); h.visible = false; this.bulb1Halves.push(h); }
    this.bulb1Sparks = new Sparks(30, 41); this.bulb1Sparks.pts.position.y = 0.17;
    const leads = tube([V(-0.012, 0.13, 0), V(-0.01, 0.1, 0)], 0.001, capM), leads2 = tube([V(0.012, 0.13, 0), V(0.01, 0.1, 0)], 0.001, capM);
    this.bulb1.add(stand, this.dial, sock, glass1, this.bulb1Fil, ...this.bulb1Halves, this.bulb1Sparks.pts, leads, leads2);
    this.bulb1.position.set(ST.bamboo + 0.13, BENCH_Y, 0.02); this.root.add(this.bulb1);

    // ---- station 5: the tungsten bulb ----
    const stand2 = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.04, 24), new THREE.MeshStandardMaterial({ color: "#2e3a4a", roughness: 0.5 })); stand2.position.y = 0.02; stand2.castShadow = true;
    const sock2 = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.04, 18), brass); sock2.position.y = 0.06;
    for (let i = 0; i < 4; i++) { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0225, 0.0018, 6, 18), brass); ring.rotation.x = Math.PI / 2; ring.position.y = 0.047 + i * 0.008; this.tung.add(ring); }
    this.tungGlass = new THREE.MeshStandardMaterial({ color: "#f4f8ff", transparent: true, opacity: 0.25, roughness: 0.03, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 2.5, emissive: new THREE.Color(1, 0.85, 0.6), emissiveIntensity: 0 });
    const glass2 = new THREE.Mesh(lathe([[0.001, 0.13], [0.03, 0.127], [0.05, 0.115], [0.058, 0.095], [0.055, 0.07], [0.04, 0.045], [0.026, 0.025], [0.022, 0.0]]), this.tungGlass);
    glass2.position.y = 0.08; glass2.renderOrder = 10;
    const coil: THREE.Vector3[] = []; for (let i = 0; i <= 80; i++) { const t = i / 80, a = t * Math.PI * 2 * 9; coil.push(V(-0.018 + 0.036 * t, 0.155 + 0.003 * Math.sin(a), 0.003 * Math.cos(a))); }
    const tm = filamentMat(); tm.emissive.setRGB(1, 0.85, 0.6);
    this.tungFil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 240, 0.0009, 6), tm);
    const tl = tube([V(-0.018, 0.155, 0), V(-0.012, 0.1, 0)], 0.001, capM), tl2 = tube([V(0.018, 0.155, 0), V(0.012, 0.1, 0)], 0.001, capM);
    this.tungGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hdr(2.2, 1.9, 1.4), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    this.tungGlow.position.y = 0.155; this.tungGlow.scale.setScalar(0.22);
    this.tung.add(stand2, sock2, glass2, this.tungFil, tl, tl2, this.tungGlow);
    this.tung.position.set(ST.tung, BENCH_Y, 0); this.root.add(this.tung);

    // ---- the pendant over the bench (switched on by the wall switch) ----
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.2, 6), new THREE.MeshStandardMaterial({ color: "#222" })); cord.position.y = 0.6;
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.12, 32, 1, true), new THREE.MeshStandardMaterial({ color: "#2f5d4a", side: THREE.DoubleSide, roughness: 0.5, metalness: 0.2 })); shade.position.y = -0.02;
    this.pendGlass = new THREE.MeshStandardMaterial({ color: "#fff6e8", roughness: 0.3, emissive: new THREE.Color(1, 0.8, 0.55), emissiveIntensity: 0 });
    const pb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 20, 16), this.pendGlass); pb.position.y = -0.09;
    this.pendGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: hdr(2, 1.6, 1.1), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); this.pendGlow.position.y = -0.09; this.pendGlow.scale.setScalar(0.5);
    this.pendant.add(cord, shade, pb, this.pendGlow); this.pendant.position.set(0.2, 2.45, -0.1); this.root.add(this.pendant);

    this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material instanceof THREE.MeshStandardMaterial && !m.material.transparent) m.receiveShadow = true; });
  }

  /** returns the post-exposure boost for the frame (glare beats) */
  update(f: number): { exposure: number; shake: number } {
    let exposure = 1, shake = 0;
    // ---- torch ----
    const torchK = seg(f, T.torchLight, T.torchLight + 8) * (1 - seg(f, T.arcIn + 4, T.arcIn + 16));
    this.torchFlame.set(f, torchK);
    this.torchSmoke.set(f, T.smoke - 6, T.arcIn + 16, 5, 75, 0.1);
    this.drips.forEach((d, i) => {
      const f0 = T.drips + i * 9, t = clamp01((f - f0) / 9);
      d.visible = f >= f0 && f < T.arcIn + 20;
      d.position.set(0.012 * (i - 1), 0.29 - t * t * 0.27, 0.014);
      d.scale.setScalar(t >= 1 ? 1.4 : 1); d.scale.y = t >= 1 ? 0.25 : 1;
      (d.material as THREE.MeshStandardMaterial).emissiveIntensity = t >= 1 ? 2 * Math.max(0, 1 - (f - f0 - 9) / 30) : 2;
    });
    // ---- curtain fire ----
    const fireK = seg(f, T.curtain, T.curtain + 14) * (1 - seg(f, T.curtainOut - 6, T.curtainOut + 6));
    this.curtainFlames.forEach((fl, i) => fl.set(f, fireK * (0.8 + 0.35 * Math.sin(i * 1.7)) * clamp01((f - T.curtain - i * 3) / 6)));
    this.curtainSmoke.set(f, T.curtain + 4, T.curtainOut + 20, 4, 70, 0.25);
    const char = seg(f, T.curtain + 4, T.curtainOut);
    if (Math.abs(char - this.curtainChar) > 0.01) { // char the lower curtain: lerp to soot from the hem up
      this.curtainChar = char;
      const p = this.curtainL.geometry.attributes.position as THREE.BufferAttribute, a = this.curtainCol.array as Float32Array;
      for (let i = 0; i < p.count; i++) {
        const v = (p.getY(i) + 0.775) / 1.55, k = char * clamp01((0.45 - v) / 0.25 + 0.3 * Math.sin(p.getX(i) * 40));
        for (let c = 0; c < 3; c++) a[i * 3 + c] = this.curtainBase[i * 3 + c] * (1 - k) + 0.05 * k;
      }
      this.curtainCol.needsUpdate = true;
    }
    // ---- arc lamp ----
    const aIn = hopIn(f, T.arcIn, 10);
    this.arc.visible = aIn.s > 0; this.arc.position.set(ST.arc, BENCH_Y + aIn.y, aIn.z);
    const burn = seg(f, T.rodsBurn, T.arcOff);
    const tipY = 0.175 - 0.035 * burn, len = 0.1 - 0.035 * burn;
    this.rods.forEach((rod, i) => {
      const s = i ? 1 : -1, bx = s * 0.07, by = 0.105, tx = s * 0.008, dir = V(tx - bx, tipY - by, 0).normalize();
      rod.scale.set(1, len, 1); rod.position.set(bx + dir.x * len / 2, by + dir.y * len / 2, 0);
      rod.rotation.z = Math.atan2(-dir.x, dir.y);
      // tips: back off along their axis as they burn, the end reaching (s*0.008, tipY)
    });
    const arcK = (f >= T.arcOn ? 1 : 0) * (f < T.arcOff ? 1 : Math.max(0, 1 - (f - T.arcOff) / 4)) * (0.8 + 0.2 * fl(f * 2, 5));
    this.arcCore.position.set(0, tipY + 0.012, 0); this.arcCore.visible = arcK > 0.02; this.arcCore.scale.setScalar(0.6 + 0.6 * arcK);
    this.arcGlow.position.copy(this.arcCore.position); this.arcGlow.scale.setScalar(0.08 + 0.06 * arcK + 0.03 * seg(f, T.harsh - 4, T.harsh + 10) * arcK);
    (this.arcGlow.material as THREE.SpriteMaterial).opacity = arcK;
    this.arcSparks.pts.position.copy(this.arcCore.position); this.arcSparks.set(f, T.arcOn, 22);
    if (f >= T.arcOn && f < T.arcOff) exposure = 1 + 0.06 * arcK + 0.18 * seg(f, T.harsh - 6, T.harsh + 6) * (1 - seg(f, T.arcOff - 20, T.arcOff));
    if (f >= T.arcOn && f < T.arcOn + 6) shake = 0.6;
    // ---- thread + jar ----
    const tIn = hopIn(f, T.threadIn, 10);
    this.thread.visible = tIn.s > 0; this.thread.position.set(ST.thread, BENCH_Y + tIn.y, tIn.z);
    const fm = this.fil.material as THREE.MeshStandardMaterial;
    const burnFlash = f >= T.threadBurn && f < T.threadGone ? 1 : 0;
    const firstGlow = seg(f, T.threadGlow - 4, T.threadGlow + 12) * (f < T.threadGone ? 1 : 0);
    // a fresh thread lowers in (from above the base) before the dome drops
    const t2 = seg(f, T.thread2In, T.thread2In + 12);
    const fresh = f >= T.thread2In;
    this.fil.visible = f < T.threadGone || fresh;
    this.fil.position.y = fresh ? 0.2 * (1 - t2) : 0;
    this.filHalves.forEach((h, i) => { h.visible = f >= T.threadGone && f < T.thread2In + 12; h.position.y = -0.09 * seg(f, T.thread2In, T.thread2In + 10); h.rotation.z = (i ? -1 : 1) * 0.0; });
    const steady = seg(f, T.steadyGlow - 6, T.steadyGlow + 14) * (1 - 0.8 * seg(f, T.blacken0, T.blacken1)) * (1 - seg(f, T.bake - 10, T.bake + 4));
    const glow3 = fresh ? steady : firstGlow * (1 + 2.5 * burnFlash);
    fm.emissiveIntensity = 5 * glow3 * (0.94 + 0.06 * fl(f, 9));
    this.threadSparks.set(f, T.threadBurn + 6, 26);
    const flash = f >= T.threadBurn ? Math.max(0, 1 - (f - T.threadBurn - 6) / 16) * (f >= T.threadBurn + 4 ? 1 : 0.3) : 0;
    this.threadFlash.scale.setScalar(0.05 + 0.25 * flash); (this.threadFlash.material as THREE.SpriteMaterial).opacity = Math.min(1, glow3 * 0.4 + flash);
    if (f >= T.threadBurn + 4 && f < T.threadBurn + 12) shake = 0.5;
    const dm = dropIn(f, T.domeDrop, T.domeDown, 0.4);
    this.dome.visible = dm.vis; this.dome.position.y = 0.025 + dm.y;
    const bl = seg(f, T.blacken0, T.blacken1);
    this.domeMat.color.setRGB(0.9 - 0.885 * bl, 0.94 - 0.925 * bl, 1 - 0.982 * bl); this.domeMat.opacity = 0.2 + 0.75 * bl;
    // soot is matte: kill the glossy warm reflections as it builds up
    this.domeMat.roughness = 0.04 + 0.6 * bl; this.domeMat.envMapIntensity = 2.5 * (1 - 0.9 * bl);
    this.pump.visible = f >= T.domeDrop - 20; this.pump.position.z = -0.4 * (1 - seg(f, T.domeDrop - 20, T.domeDrop - 8));
    const stroke = f >= T.pump0 && f < T.pump1 ? 0.5 - 0.5 * Math.cos(((f - T.pump0) / 16) * Math.PI * 2) : 0;
    this.pumpRod.position.y = 0.15 - 0.07 * stroke;
    // air dots: drifting inside the jar, each leaves through the tube between pump0 and airGone
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    this.air.visible = f >= T.domeDown && f < T.airGone + 10;
    this.airSeeds.forEach(([sx, sy, sz, ph, lv], i) => {
      const leave = T.pump0 + lv * (T.airGone - T.pump0 - 14), t = clamp01((f - leave) / 14);
      const home = V(sx * 0.065 + 0.008 * Math.sin(f * 0.06 + ph), 0.04 + sy * 0.15 + 0.008 * Math.cos(f * 0.05 + ph), sz * 0.05);
      const exit = V(0.085, 0.03, 0);
      const p = home.lerp(exit, ease(t));
      const s = t >= 1 ? 0 : 1;
      m4.compose(p.add(V(0, 0.025, 0)), q, sc.set(s, s, s)); this.air.setMatrixAt(i, m4);
    });
    this.air.instanceMatrix.needsUpdate = true;
    // ---- oven + bamboo + bulb 1 ----
    const oIn = hopIn(f, T.bake - 16, 10);
    this.oven.visible = oIn.s > 0; this.oven.position.set(ST.bamboo - 0.06, BENCH_Y + oIn.y, oIn.z);
    const baking = seg(f, T.bake, T.bake + 8) * (1 - seg(f, T.charred + 10, T.charred + 30));
    this.ovenGlow.color.setRGB(0.2 + 3.2 * baking * (0.9 + 0.1 * fl(f, 3)), 0.06 + 1.3 * baking, 0.02 + 0.2 * baking);
    const ch = seg(f, T.bake + 4, T.charred);
    this.bambooMat.color.setRGB(0.56 - 0.5 * ch, 0.68 - 0.62 * ch, 0.29 - 0.25 * ch);
    // the charred strip hops from the oven top into the bulb, shrinking into the filament
    const fly = seg(f, T.charred, T.bulbIn + 12);
    const from = V(0, 0.155, 0), to = V(0.19, 0.25, 0.02);
    this.bambooStrip.position.copy(from.clone().lerp(to, fly)).add(V(0, Math.sin(Math.PI * fly) * 0.12, 0));
    this.bambooStrip.scale.setScalar(1 - 0.75 * fly); this.bambooStrip.visible = fly < 0.98;
    const b1 = dropIn(f, T.bulbIn, T.bulbIn + 10, 0.35);
    this.bulb1.visible = f >= T.bulbIn - 2; this.bulb1.position.y = BENCH_Y + (b1.vis ? b1.y : 0.35);
    const broken = f >= T.bambooBreak + 4;
    const dialK = seg(f, T.dial, T.dial + 22);
    this.dial.rotation.z = -dialK * 2.2;
    const g1 = seg(f, T.bulbGlow - 4, T.bulbGlow + 10) * (1 + 1.6 * dialK) * (broken ? 0 : 1);
    (this.bulb1Fil.material as THREE.MeshStandardMaterial).emissiveIntensity = 4 * g1 * (0.95 + 0.05 * fl(f, 4));
    this.bulb1Glass.emissiveIntensity = 0.25 * g1;
    this.bulb1Fil.visible = !broken && f >= T.bulbIn + 10;
    this.bulb1Halves.forEach((h) => (h.visible = broken));
    this.bulb1Sparks.set(f, T.bambooBreak + 2, 24);
    if (f >= T.bambooBreak && f < T.bambooBreak + 8) { shake = 0.5; exposure = 1.3; }
    // the wall clock races through "a thousand hours"
    const spin = seg(f, T.clock0, T.clock1);
    this.clockBig.rotation.z = -(0.3 + spin * Math.PI * 2 * 24); this.clockSmall.rotation.z = -(1.9 + spin * Math.PI * 2 * 2);
    // ---- tungsten ----
    const tb = dropIn(f, T.tungIn, T.tungIn + 10, 0.35);
    this.tung.visible = tb.vis; this.tung.position.y = BENCH_Y + tb.y;
    const tg = seg(f, T.tungOn - 2, T.tungOn + 8);
    (this.tungFil.material as THREE.MeshStandardMaterial).emissiveIntensity = 9 * tg;
    this.tungGlass.emissiveIntensity = 0.35 * tg;
    (this.tungGlow.material as THREE.SpriteMaterial).opacity = 0.9 * tg;
    if (f >= T.tungOn && f < T.tungOn + 5) exposure = 1.25;
    // ---- cosy: the switch, the pendant, the door ----
    const sw = f >= T.switchOn ? 1 : 0;
    this.toggle.rotation.x = sw ? 0.5 : -0.5;
    const pk = seg(f, T.switchOn, T.switchOn + 4);
    this.pendGlass.emissiveIntensity = 3 * pk; (this.pendGlow.material as THREE.SpriteMaterial).opacity = pk;
    this.pendLight.intensity = 2.6 * pk; this.pendLight.position.set(this.pendant.position.x, this.pendant.position.y - 0.12, this.pendant.position.z);
    // the door swings open for the cartel and closes behind them before the payoff wide shot
    this.door.rotation.y = -1.25 * seg(f, T.cartelIn - 10, T.cartelIn + 6) * (1 - seg(f, T.fine + 20, T.fine + 44));

    // ---- the invention light: one shadow-casting point light on the newest light ----
    const P = (g: THREE.Object3D, y: number) => V(g.position.x, g.position.y + y, g.position.z + 0.02);
    let pos = P(this.torch, 0.36), col: [number, number, number] = [1, 0.55, 0.22], k = 1.6 * torchK * (0.9 + 0.1 * fl(f, 1)) + 0.9 * fireK;
    if (f >= T.arcIn) { pos = P(this.arc, tipY + 0.012); col = [0.85, 0.9, 1]; k = Math.max(k * (1 - seg(f, T.arcIn, T.arcIn + 12)), 2.6 * arcK * (1 + 0.4 * seg(f, T.harsh - 6, T.harsh + 6))); }
    if (f >= T.threadIn) { pos = P(this.thread, 0.125); col = [1, 0.5, 0.18]; k = Math.max(k * (f < T.arcOff + 4 ? 1 : 0), 0.9 * glow3 + 2 * flash); }
    if (f >= T.bake - 16) { pos = P(this.oven, 0.08).add(V(0, 0, 0.08)); col = [1, 0.45, 0.15]; k = Math.max(0.9 * steady, 0.6 * baking); }
    if (f >= T.bulbIn) { pos = P(this.bulb1, 0.17); col = [1, 0.6, 0.28]; k = Math.max(0.4 * baking, 1.6 * g1); }
    if (f >= T.tungIn) { pos = P(this.tung, 0.155); col = [1, 0.86, 0.66]; k = 3.2 * tg; }
    this.inv.position.copy(pos); this.inv.color.setRGB(...col); this.inv.intensity = k;
    // room: cold night that warms rung by rung, full cosy after the switch
    const warm = 0.25 * seg(f, T.tungOn, T.tungOn + 20) + 0.75 * pk;
    this.hemi.color.setRGB(0.35 + 0.55 * warm, 0.42 + 0.33 * warm, 0.7 - 0.25 * warm); this.hemi.intensity = 0.6 + 0.5 * warm;
    this.scene.environmentIntensity = 0.25 + 0.3 * warm;
    this.moon.intensity = 0.55 * (1 - 0.5 * warm);
    return { exposure, shake };
  }
}
