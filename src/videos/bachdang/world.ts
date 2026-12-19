// The Bạch Đằng estuary as a warm toy diorama: one long model that holds every place of the story.
// River along x (sea at +x), a field of iron-capped stakes across the mouth, banks with trees and reeds, Ngô Quyền's
// command post on the north bank, the inland citadel (ring walls), the Han king's island camp at Hải Môn, limestone
// karsts at sea. The water plane rises and falls on word times (the tide is the hidden reason of the story).
// PBR world (no world ink), IBL + one warm shadowing sun whose shadow box follows the look point.
// Everything is a pure function of the frame (Remotion renders frames out of order).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { rng, fbm } from "./tex";
import { MobKit, MobCard } from "./chars";
import { INK, Outfit } from "./toon";
import { NOINK } from "./ink";
import { ctex, rep as repTex } from "./paint";
import { T, RIVER_HALF, BANK_EDGE, BANK_Y, STAKE_X0, STAKE_X1, STAKE_H, WATER_LOW, WATER_HIGH, CAMP, CITADEL, HAIMON, SHIP_DRAFT } from "./story";

// ---------------- helpers ----------------
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const ease = (t: number) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
export const seg = (f: number, a: number, b: number) => ease((f - a) / (b - a));
const sstep = (a: number, b: number, x: number) => ease((x - a) / (b - a));
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const std = (color: string, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) => {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
};

// ---------------- hand-painted textures (greys multiply the vertex / material colour) ----------------
const pickc = <X,>(r: () => number, a: X[]) => a[Math.floor(r() * a.length) % a.length];
/** ground: short brush dabs and grass flicks in greys, multiplied with the terrain's zone colours */
const brushTex = () => ctex("bd_brush", 1024, 1024, (g, r) => {
  g.fillStyle = "#dcdcdc"; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 260; i++) { g.fillStyle = pickc(r, ["rgba(255,255,255,.22)", "rgba(150,150,150,.18)"]); g.beginPath(); g.ellipse(r() * 1024, r() * 1024, 40 + r() * 90, 20 + r() * 40, r() * 3, 0, 7); g.fill(); }
  g.lineCap = "round";
  for (let i = 0; i < 7000; i++) {
    const x = r() * 1024, y = r() * 1024, l = 4 + r() * 10, v = Math.floor(165 + r() * 90);
    g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 1.5 + r() * 2;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 6, y - l); g.stroke();
  }
});
/** water: muddy teal with painted ripple strokes and a few glints */
const waterTex = () => ctex("bd_water", 512, 512, (g, r) => {
  g.fillStyle = "#3f766c"; g.fillRect(0, 0, 512, 512);
  g.lineCap = "round";
  for (let i = 0; i < 110; i++) {
    const x = r() * 512, y = r() * 512, l = 30 + r() * 70;
    g.strokeStyle = pickc(r, ["rgba(120,185,170,.55)", "rgba(70,130,120,.5)", "rgba(200,235,220,.45)"]); g.lineWidth = 3 + r() * 3;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 6, x + l, y); g.stroke();
  }
  for (let i = 0; i < 30; i++) { g.fillStyle = "rgba(255,255,245,.75)"; g.fillRect(r() * 512, r() * 512, 6 + r() * 8, 2); }
});
/** leaves: dark and light blobs in greys (each tree tints it) */
const leafTex = () => ctex("bd_leaf", 512, 512, (g, r) => {
  g.fillStyle = "#c8c8c8"; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) { const v = Math.floor(120 + r() * 135); g.fillStyle = `rgba(${v},${v},${v},.8)`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 6 + r() * 14, 4 + r() * 9, r() * 3, 0, 7); g.fill(); }
});
const barkTex = () => ctex("bd_bark", 128, 256, (g, r) => {
  g.fillStyle = "#cfcfcf"; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 60; i++) { const v = Math.floor(110 + r() * 120); g.strokeStyle = `rgb(${v},${v},${v})`; g.lineWidth = 2 + r() * 3; const x = r() * 128; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (r() - 0.5) * 12, 256); g.stroke(); }
});
/** limestone karst: warm grey with vertical rain streaks, dark cracks and moss dabs toward the top */
const karstTex = () => ctex("bd_karst", 512, 1024, (g, r) => {
  const gr = g.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, "#b9b8a4"); gr.addColorStop(1, "#a29d88");
  g.fillStyle = gr; g.fillRect(0, 0, 512, 1024);
  g.lineCap = "round";
  for (let i = 0; i < 160; i++) { const x = r() * 512, y = r() * 1024, l = 60 + r() * 260; g.strokeStyle = pickc(r, ["rgba(90,88,78,.35)", "rgba(230,228,210,.35)", "rgba(120,110,90,.3)"]); g.lineWidth = 2 + r() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 14, y + l); g.stroke(); }
  for (let i = 0; i < 40; i++) { let x = r() * 512, y = r() * 1024; g.strokeStyle = "rgba(50,45,40,.6)"; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (r() - 0.5) * 30; y += 15 + r() * 30; g.lineTo(x, y); } g.stroke(); }
  for (let i = 0; i < 500; i++) { const y = Math.pow(r(), 2.2) * 600; g.fillStyle = pickc(r, ["rgba(80,120,60,.75)", "rgba(110,150,70,.7)", "rgba(60,95,50,.75)"]); g.beginPath(); g.ellipse(r() * 512, y, 4 + r() * 10, 3 + r() * 6, r() * 3, 0, 7); g.fill(); }
});

// ---------------- terrain ----------------
/** ground height: riverbed ~0, banks up to BANK_Y, the banks fall into the sea past x 45, an island at Hải Môn */
export const groundY = (x: number, z: number) => {
  const az = Math.abs(z);
  const seaK = sstep(40, 58, x);
  let y = sstep(RIVER_HALF, BANK_EDGE, az) * BANK_Y;
  if (az > BANK_EDGE) y += 0.5 * (fbm(x / 9, z / 9, 3, 3) - 0.5) + sstep(32, 55, az) * 7 * fbm(x / 20, z / 20, 3, 7);
  y = y * (1 - seaK) - 2.2 * seaK;
  if (az < RIVER_HALF) y += 0.12 * (fbm(x / 3, z / 3, 2, 5) - 0.5);
  const d = Math.hypot(x - HAIMON.x, z - HAIMON.z);
  y = Math.max(y, -2.2 + 8.4 * (1 - sstep(8, 15, d)) + 0.3 * (fbm(x / 4, z / 4, 2, 9) - 0.5));
  return y;
};
/** flat plots for buildings and the cast: the camp, the citadel, the island top */
const FLATS: [number, number, number][] = [[CAMP.x, CAMP.z, 6], [CITADEL.x, CITADEL.z, 15], [HAIMON.x, HAIMON.z, 7]];
export const landY = (x: number, z: number) => {
  let y = groundY(x, z);
  for (const [fx, fz, r] of FLATS) {
    const k = 1 - sstep(r * 0.7, r, Math.hypot(x - fx, z - fz));
    if (k > 0) y = y * (1 - k) + groundY(fx, fz) * k;
  }
  return y;
};

// ---------------- the water level (frame -> metres) ----------------
export const MUD = 0.3;
export const waterAt = (f: number) => {
  // beat 1 and the coda: mud flats (the diggers stand on the bed); the story low water is WATER_LOW
  let y = MUD;
  y += (WATER_HIGH - MUD) * seg(f, T.flood0, T.flood1);
  // beat 5: the shoreline breathes in and out (stays above the stake tips)
  if (f > T.breathe0 && f < T.breathe1 + 20) y += 0.4 * Math.sin(Math.PI * 2 * clamp01((f - T.breathe0) / (T.breathe1 + 20 - T.breathe0)));
  y += 0.25 * seg(f, T.highWater, T.highWater + 30);
  // the ebb: slow to the first tips, then fast to the whole field
  y -= (WATER_HIGH + 0.25 - 3.05) * seg(f, T.ebb0, T.tips + 16);
  y -= (3.05 - WATER_LOW) * seg(f, T.ebbFast, T.forest + 10);
  // coda: back to the mud flats for the new stake (behind the location fade)
  y -= (WATER_LOW - MUD) * seg(f, T.coda - 24, T.coda - 4);
  return y + 0.03 * Math.sin(f * 0.07);
};

// ---------------- stakes ----------------
export type Stake = { x: number; z: number; tilt: number; yaw: number; h: number };
export const STAKES: Stake[] = (() => {
  const r = rng(31), out: Stake[] = [];
  for (let x = STAKE_X0; x <= STAKE_X1; x += 1.15) for (let z = -RIVER_HALF + 0.8; z <= RIVER_HALF - 0.8; z += 1.1) {
    out.push({ x: x + (r() - 0.5) * 0.5, z: z + (r() - 0.5) * 0.5, tilt: 0.28 + (r() - 0.5) * 0.12, yaw: (r() - 0.5) * 0.4, h: STAKE_H * (0.92 + r() * 0.1) });
  }
  return out;
})();
/** top of the stake field under a ship's keel at (x, z) (for the impaling) */
export const stakeTopNear = (x: number) => (x > STAKE_X0 - 1 && x < STAKE_X1 + 1 ? STAKE_H * 0.92 : -10);

// ---------------- ships ----------------
const hullGeo = (L: number, W: number, H: number) => {
  const s = new THREE.Shape();
  s.moveTo(-L / 2, -W * 0.38); s.quadraticCurveTo(-L / 2 - 0.15, 0, -L / 2, W * 0.38);
  s.quadraticCurveTo(-L * 0.1, W / 2, L * 0.18, W * 0.46); s.quadraticCurveTo(L * 0.42, W * 0.3, L / 2, 0);
  s.quadraticCurveTo(L * 0.42, -W * 0.3, L * 0.18, -W * 0.46); s.quadraticCurveTo(-L * 0.1, -W / 2, -L / 2, -W * 0.38);
  const g = new THREE.ExtrudeGeometry(s, { depth: H, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 16 });
  g.rotateX(-Math.PI / 2);
  // sweep the sheer: bow and stern rise
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); if (y > H * 0.5) p.setY(i, y + 0.5 * Math.pow(Math.abs(x) / (L / 2), 2.2)); }
  g.computeVertexNormals();
  return g;
};
const sailTex = (base: string) => canvasTex(128, 160, (g) => {
  g.fillStyle = base; g.fillRect(0, 0, 128, 160);
  const r = rng(3);
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.06})`; g.fillRect(r() * 128, r() * 160, 3, 3); }
  g.fillStyle = "rgba(40,22,14,0.85)"; for (let y = 10; y < 160; y += 25) g.fillRect(0, y, 128, 4); // battens
});
const SAIL_HAN = sailTex("#8e2c22"), SAIL_VIET = sailTex("#d8c39a");
// ---------------- mobs: card soldiers sharing a few pre-drawn textures ----------------
const MSK = "#f0cfa8";
const VIET = (j: string): Outfit => ({ jacket: j, pants: "#4a3a2a", boots: INK, hat: "caping", build: "adult", skin: MSK, belt: null, spear: true });
const HAN = (j: string): Outfit => ({ jacket: j, pants: "#2a2228", boots: INK, hat: "cap", cap: "#1b1718", build: "adult", skin: MSK, belt: null, spear: true });
export const MOB = { viet: 0, viet2: 1, rower: 2, han: 3, han2: 4 } as const;
let KIT: MobKit | null = null;
const kit = () => (KIT ??= new MobKit([
  { o: VIET("#7b3b2a"), opts: { mode: "stand", expr: "determined", seed: 21 } },
  { o: VIET("#5b6b3a"), opts: { mode: "stand", expr: "stern", seed: 22 } },
  { o: { ...VIET("#7b3b2a"), spear: false }, opts: { mode: "stand", expr: "determined", arm: "reach", armK: 1, crouch: 0.6, seed: 23 } },
  { o: HAN("#2a2530"), opts: { mode: "stand", expr: "smug", seed: 24 } },
  { o: HAN("#7d2a24"), opts: { mode: "stand", expr: "stern", seed: 25 } },
]));
/** camera position for the mob billboards, set by World.update before anything else moves */
export const CAMPOS = new THREE.Vector3();
type Mob = { m: MobCard; x: number; y: number; z: number; row?: boolean };

export class Ship {
  g = new THREE.Group(); body = new THREE.Group(); pegs: Mob[] = []; flag: THREE.Mesh; sails: THREE.Mesh[] = []; oars: THREE.Mesh[] = [];
  constructor(public big: boolean, seed: number) {
    const L = big ? 9.5 : 4.4, W = big ? 3.1 : 1.35, H = big ? 1.5 : 0.62;
    const hull = new THREE.Mesh(hullGeo(L, W, H), std(big ? "#3a2a26" : "#9a6a3e", 0.75)); hull.castShadow = hull.receiveShadow = true;
    this.body.add(hull);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(L * 0.8, 0.12, W * 0.92), std(big ? "#b3332a" : "#6e4a2c", 0.6)); trim.position.y = H + 0.02; this.body.add(trim);
    const r = rng(seed);
    if (big) {
      const deck = new THREE.Mesh(new THREE.BoxGeometry(L * 0.78, 0.1, W * 0.8), std("#7a5634", 0.8)); deck.position.y = H + 0.06; deck.receiveShadow = true; this.body.add(deck);
      const cab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.3, W * 0.72), std("#4a2f25", 0.7)); cab.position.set(-L * 0.32, H + 0.7, 0); cab.castShadow = true; this.body.add(cab);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, W * 0.86), std("#1f1a1c", 0.6)); roof.position.set(-L * 0.32, H + 1.42, 0); this.body.add(roof);
      for (const [mx, mh, sw, sh] of [[0.6, 7.2, 3.6, 4.6], [L * 0.3, 5.2, 2.4, 3.2]] as const) {
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, mh, 8), std("#4b3322", 0.7)); mast.position.set(mx, H + mh / 2, 0); mast.castShadow = true; this.body.add(mast);
        const sail = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh, 6, 6), new THREE.MeshStandardMaterial({ map: SAIL_HAN, roughness: 0.85, side: THREE.DoubleSide }));
        const sp = sail.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < sp.count; i++) sp.setZ(i, 0.25 * Math.sin(((sp.getX(i) / sw) + 0.5) * Math.PI));
        sail.geometry.computeVertexNormals();
        sail.rotation.y = Math.PI / 2 + 0.25; sail.position.set(mx - 0.1, H + mh - sh / 2 - 0.3, 0); sail.castShadow = true; sail.userData.y = sail.position.y; sail.userData.h = sh; this.sails.push(sail); this.body.add(sail);
      }
      this.flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), std("#1b1718", 0.7, { side: THREE.DoubleSide }));
      this.flag.position.set(-L * 0.45, H + 3.3, 0); this.body.add(this.flag);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), std("#3a2a1e")); pole.position.set(-L * 0.45 - 0.55, H + 2.8, 0); this.body.add(pole);
      for (let i = 0; i < 5; i++) { const m = new MobCard(this.body, kit(), r() < 0.5 ? MOB.han : MOB.han2, seed * 7 + i, 0.72); this.pegs.push({ m, x: -1.6 + i * 1.05 + (r() - 0.5) * 0.3, y: H + 0.12, z: (i % 2 ? 1 : -1) * 0.75 }); }
    } else {
      for (let i = 0; i < 2; i++) {
        const m = new MobCard(this.body, kit(), MOB.rower, seed * 5 + i, 0.62); this.pegs.push({ m, x: -0.8 + i * 1.4, y: H - 0.15, z: 0, row: true });
        const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), std("#c8a070", 0.7)); oar.rotation.x = 1.1; oar.position.set(-0.8 + i * 1.4, H + 0.3, 0.75); oar.name = "oar"; this.body.add(oar); this.oars.push(oar);
      }
      this.flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.38), std("#c7302a", 0.7, { side: THREE.DoubleSide }));
      this.flag.position.set(-L * 0.45, H + 1.3, 0); this.body.add(this.flag);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6), std("#3a2a1e")); pole.position.set(-L * 0.45 - 0.27, H + 0.95, 0); this.body.add(pole);
    }
    this.g.add(this.body);
  }
  /** 0..1: the sails are struck (lowered down the masts, folded to a bundle at the boom) */
  strike(k: number) { for (const sl of this.sails) { const sy = 1 - 0.85 * k; sl.scale.set(1, sy, 1); sl.position.y = sl.userData.y + (sl.userData.h * (1 - sy)) / 2; } }
  /** deck height above the hull origin */
  get deck() { return this.big ? 1.62 : 0.6; }
  /** x, z, heading (rad, 0 = bow to +x), water level, roll/pitch (rad), extra sink (m), rowing phase */
  set(f: number, x: number, z: number, heading: number, water: number, roll = 0, pitch = 0, sink = 0, row = 0) {
    this.g.position.set(x, water - (this.big ? SHIP_DRAFT : 0.3) - sink + 0.04 * Math.sin(f * 0.09 + x), z);
    this.g.rotation.set(0, -heading, 0);
    this.body.rotation.set(roll + 0.015 * Math.sin(f * 0.07 + z), 0, pitch);
    this.flag.rotation.y = 0.3 * Math.sin(f * 0.21 + x);
    this.g.updateMatrixWorld();
    for (const p of this.pegs) p.m.set(f, p.x, p.y, p.z, CAMPOS, p.row && row ? row : 0);
    this.oars.forEach((o, i) => (o.rotation.z = row ? 0.5 * Math.sin(f * 0.3 * row + i) : 0));
  }
}

// ---------------- the world ----------------
export class World {
  root = new THREE.Group(); scene: THREE.Scene;
  sun: THREE.DirectionalLight; hemi: THREE.HemisphereLight;
  water: THREE.Mesh; waterMat: THREE.MeshStandardMaterial; underFog = new THREE.Color("#2f5f5a"); skyFog = new THREE.Color("#e9d2ac");
  sky: THREE.Mesh;
  stakes: THREE.InstancedMesh; tips: THREE.InstancedMesh;
  hookStake = new THREE.Group(); newStake = new THREE.Group();
  fleet: Ship[] = []; boats: Ship[] = []; envoyBoat: Ship;
  kingFlag!: THREE.Mesh; campFlags: THREE.Mesh[] = []; drum!: THREE.Mesh;

  constructor(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    this.scene = scene;
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    scene.environmentIntensity = 0.45;
    scene.fog = new THREE.Fog(this.skyFog.clone(), 70, 230);
    scene.background = this.skyFog.clone();

    // ---- lights: warm late sun (diorama), side-on so the cutouts' shadows read ----
    this.sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.86, 0.68), 3.2);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 3;
    this.root.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(new THREE.Color(0.75, 0.8, 1.0), new THREE.Color(0.45, 0.35, 0.22), 0.7);
    this.root.add(this.hemi);

    // ---- sky dome (warm gradient) ----
    const skyT = canvasTex(4, 256, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, "#7fa9d6"); gr.addColorStop(0.55, "#cfe0e8"); gr.addColorStop(0.8, "#f3dcb2"); gr.addColorStop(1, "#f0c890");
      g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 16), new THREE.MeshBasicMaterial({ map: skyT, side: THREE.BackSide, fog: false, toneMapped: true }));
    this.sky.layers.set(NOINK); this.root.add(this.sky);

    // ---- terrain with vertex colours: mud bed, wet sand, grass, island sand ----
    const tg = new THREE.PlaneGeometry(240, 150, 240, 150); tg.rotateX(-Math.PI / 2); tg.translate(10, 0, 0);
    const tp = tg.attributes.position as THREE.BufferAttribute, cols = new Float32Array(tp.count * 3);
    const mud = new THREE.Color("#6e5234"), sand = new THREE.Color("#c9a86e"), grass = new THREE.Color("#7f9c4c"), grass2 = new THREE.Color("#5a8240"), c = new THREE.Color();
    for (let i = 0; i < tp.count; i++) {
      const x = tp.getX(i), z = tp.getZ(i), y = landY(x, z); tp.setY(i, y);
      const n = fbm(x / 6, z / 6, 3, 11);
      if (y < 1.6) c.copy(mud).lerp(sand, clamp01((y - 0.4) / 1.2) * 0.4);
      else if (y < BANK_Y - 1.2 && Math.abs(z) < BANK_EDGE + 1) c.copy(sand).lerp(mud, 0.35 + 0.2 * n);
      else c.copy(grass).lerp(grass2, n);
      if (Math.hypot(x - HAIMON.x, z - HAIMON.z) < 15 && y < 4.5) c.copy(sand);
      cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
    }
    tg.setAttribute("color", new THREE.BufferAttribute(cols, 3)); tg.computeVertexNormals();
    const terrain = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, map: repTex(brushTex(), 40, 25) }));
    terrain.receiveShadow = true; this.root.add(terrain);

    // ---- water ----
    this.waterMat = new THREE.MeshStandardMaterial({ map: repTex(waterTex(), 40, 26), roughness: 0.35, metalness: 0.0, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: true });
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(260, 170, 1, 1), this.waterMat);
    this.water.rotation.x = -Math.PI / 2; this.water.position.x = 10; this.water.renderOrder = 2; this.water.receiveShadow = true;
    this.root.add(this.water);

    // ---- the stake field: wooden shafts (instanced) + iron caps ----
    const shaft = new THREE.CylinderGeometry(0.1, 0.15, 1, 8); shaft.translate(0, 0.5, 0);
    const cap = new THREE.ConeGeometry(0.13, 0.42, 8); cap.translate(0, 0.21, 0);
    const woodM = std("#8a6640", 0.85), ironM = std("#3c3f46", 0.35, { metalness: 0.8 });
    this.stakes = new THREE.InstancedMesh(shaft, woodM, STAKES.length + 2); this.tips = new THREE.InstancedMesh(cap, ironM, STAKES.length + 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    STAKES.forEach((s, i) => {
      e.set(0, s.yaw, -s.tilt, "YXZ"); q.setFromEuler(e);
      m4.compose(V(s.x, 0, s.z), q, V(1, s.h - 0.42, 1)); this.stakes.setMatrixAt(i, m4);
      const top = V(0, s.h - 0.42, 0).applyQuaternion(q).add(V(s.x, 0, s.z));
      m4.compose(top, q, V(1, 1, 1)); this.tips.setMatrixAt(i, m4);
    });
    this.stakes.count = this.tips.count = STAKES.length;
    this.stakes.castShadow = this.tips.castShadow = true; this.stakes.receiveShadow = true;
    this.root.add(this.stakes, this.tips);
    // the hero stakes: the one hammered in the hook (driven down per blow) and the coda's new one
    for (const g of [this.hookStake, this.newStake]) {
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, STAKE_H - 0.42, 10), woodM); sh.position.y = (STAKE_H - 0.42) / 2; sh.castShadow = true;
      const tp2 = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.42, 10), ironM); tp2.position.y = STAKE_H - 0.21; tp2.castShadow = true;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.08, 10), ironM); band.position.y = STAKE_H - 0.46;
      g.add(sh, tp2, band); g.rotation.z = -0.28; this.root.add(g);
    }
    this.hookStake.position.set(STAKE_X0 - 1.1, 0, 3.2);
    this.newStake.position.set(STAKE_X0 - 2.6, 0, -6.4); // = NS in BachDang.tsx

    // ---- banks: trees, bushes, reeds ----
    const r = rng(7);
    const crown = new THREE.IcosahedronGeometry(1, 1), trunk = new THREE.CylinderGeometry(0.12, 0.18, 1, 6); trunk.translate(0, 0.5, 0);
    const leafMs = ["#4f8a3c", "#6aa846", "#3d7a40", "#7cb24e"].map((cl) => std(cl, 0.9, { map: leafTex() }));
    const trunkM = std("#7a5636", 0.9, { map: barkTex() });
    const avoid = (x: number, z: number) => FLATS.some(([fx, fz, rr]) => Math.hypot(x - fx, z - fz) < rr + 1.5);
    for (let i = 0; i < 420; i++) {
      const x = -95 + r() * 150, z = (r() < 0.5 ? -1 : 1) * (BANK_EDGE + 2 + r() * 45);
      if (avoid(x, z) || x > 50) continue;
      const y = landY(x, z), s = 1.2 + r() * 1.8, t = new THREE.Group();
      const tr = new THREE.Mesh(trunk, trunkM); tr.scale.set(1, s * 1.2, 1); tr.castShadow = true;
      const cr = new THREE.Mesh(crown, leafMs[i % 4]); cr.position.y = s * 1.2 + s * 0.6; cr.scale.set(s, s * 0.9, s); cr.castShadow = true; cr.receiveShadow = true;
      t.add(tr, cr); t.position.set(x, y - 0.1, z); this.root.add(t);
    }
    // reeds along both waterlines (scale cue at the water's edge)
    const reed = new THREE.ConeGeometry(0.05, 1, 4); reed.translate(0, 0.5, 0);
    const reeds = new THREE.InstancedMesh(reed, std("#8a9a4a", 0.8), 2600);
    let n = 0;
    for (let i = 0; i < 2600; i++) {
      const x = -95 + r() * 140, side = r() < 0.5 ? -1 : 1, z = side * (RIVER_HALF + 1.6 + r() * 2.6);
      const y = landY(x, z), h = 0.6 + r() * 0.9;
      e.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3); q.setFromEuler(e);
      m4.compose(V(x, y - 0.05, z), q, V(1, h, 1)); reeds.setMatrixAt(n++, m4);
    }
    reeds.count = n; this.root.add(reeds);

    // ---- limestone karsts at sea (Hạ Long), rounded and streaked ----
    const karstM = std("#ffffff", 0.95, { map: karstTex() }), karstTop = std("#5f8a42", 0.9, { map: leafTex() });
    for (let i = 0; i < 16; i++) {
      const x = 78 + r() * 70, z = -70 + r() * 140, h = 10 + r() * 22, w = 3 + r() * 5;
      if (Math.abs(z) < 12 && x < 100) continue;
      const g = new THREE.CylinderGeometry(w * 0.75, w, h, 9, 6); g.translate(0, h / 2, 0);
      const p = g.attributes.position as THREE.BufferAttribute;
      for (let k = 0; k < p.count; k++) { const s = 1 + 0.18 * (fbm(p.getX(k) * 0.4 + i, p.getY(k) * 0.3, 2, i) - 0.5) * 2; p.setX(k, p.getX(k) * s); p.setZ(k, p.getZ(k) * s); }
      g.computeVertexNormals();
      const k = new THREE.Mesh(g, karstM); k.position.set(x, -2.5, z); k.castShadow = true; this.root.add(k);
      const top = new THREE.Mesh(new THREE.SphereGeometry(w * 0.8, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2), karstTop); top.position.set(x, h - 2.6, z); top.scale.y = 0.5; this.root.add(top);
    }

    // ---- Ngô Quyền's command post: a tent, red banners, a war drum ----
    const cy = landY(CAMP.x, CAMP.z);
    const tent = new THREE.Mesh(new THREE.ConeGeometry(2.4, 2.4, 4), std("#c9a46a", 0.85)); tent.rotation.y = Math.PI / 4; tent.position.set(CAMP.x - 3.5, cy + 1.2, CAMP.z - 3); tent.castShadow = true; this.root.add(tent);
    const pole = (x: number, z: number, h: number, col: string, w = 0.9, hh = 1.6) => {
      const y0 = landY(x, z);
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, h, 6), std("#4a3322")); p.position.set(x, y0 + h / 2, z); p.castShadow = true; this.root.add(p);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, hh, 4, 1), std(col, 0.75, { side: THREE.DoubleSide })); fl.geometry.translate(w / 2, 0, 0);
      fl.position.set(x + 0.05, y0 + h - hh / 2 - 0.1, z); fl.castShadow = true; this.root.add(fl);
      return fl;
    };
    for (const [dx, dz] of [[-4.5, 1.5], [3.5, -1], [0.5, -3.5]]) this.campFlags.push(pole(CAMP.x + dx, CAMP.z + dz, 4.2, "#c3302b"));
    this.drum = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.7, 20), [std("#8a2a20", 0.6), std("#e8d6b0", 0.7), std("#e8d6b0", 0.7)]);
    this.drum.rotation.z = Math.PI / 2; this.drum.position.set(CAMP.x + 2.4, cy + 0.9, CAMP.z + 1.8); this.drum.castShadow = true; this.root.add(this.drum);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.55, 0.8), std("#5a3a24")); stand.position.set(CAMP.x + 2.4, cy + 0.28, CAMP.z + 1.8); this.root.add(stand);
    // a few peg guards at the post (mob, idle)
    for (let i = 0; i < 4; i++) this.landMob(i % 2 ? MOB.viet2 : MOB.viet, CAMP.x - 5 + i * 1.1, CAMP.z - 5.5, 30 + i);

    // ---- the citadel (Cổ Loa): three earthen ring walls with gates, a hall in the middle ----
    const ccy = landY(CITADEL.x, CITADEL.z);
    const wallM = std("#a98458", 0.95, { flatShading: true }), palis = std("#6b4a2e", 0.8);
    for (const [rad, gate] of [[6.5, 0], [10, 1.9], [13.5, 3.6]] as const) {
      const arc = Math.PI * 2 - 0.55;
      const t = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.9, 6, 48, arc), wallM);
      t.rotation.x = -Math.PI / 2; t.rotation.z = gate + 0.28 + Math.PI / 2; t.scale.set(1, 1, 0.9); t.position.set(CITADEL.x, ccy - 0.2, CITADEL.z); t.castShadow = t.receiveShadow = true;
      this.root.add(t);
    }
    // hall: stilted base, red pillars, a big curved hip roof
    const hall = new THREE.Group(); hall.position.set(CITADEL.x, ccy, CITADEL.z - 1.5);
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.6, 3.8), std("#9e8a6a", 0.9)); base.position.y = 0.3; base.receiveShadow = true; hall.add(base);
    for (const px of [-2.6, -0.9, 0.9, 2.6]) for (const pz of [-1.4, 1.4]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 2.4, 10), std("#a82a22", 0.55)); p.position.set(px, 1.8, pz); p.castShadow = true; hall.add(p); }
    const wallIn = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.2, 2.4), std("#d8c39a", 0.9)); wallIn.position.y = 1.7; hall.add(wallIn);
    const roofG = new THREE.ConeGeometry(4.9, 2.2, 4, 1); roofG.rotateY(Math.PI / 4); roofG.scale(1.25, 1, 0.8);
    const roof = new THREE.Mesh(roofG, std("#5a3a2e", 0.7)); roof.position.y = 4.1; roof.castShadow = true; hall.add(roof);
    for (const sx of [-1, 1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.9, 6), std("#5a3a2e", 0.7)); horn.position.set(sx * 3.9, 3.35, 0); horn.rotation.z = sx * -0.9; hall.add(horn); }
    this.root.add(hall);
    pole(CITADEL.x - 4.5, CITADEL.z + 3, 5, "#c3302b"); pole(CITADEL.x + 4.5, CITADEL.z + 3, 5, "#c3302b");
    for (let i = 0; i < 6; i++) { const sd = i < 3 ? -1 : 1; this.landMob(i % 2 ? MOB.viet2 : MOB.viet, CITADEL.x + sd * (4.2 + (i % 3) * 1.1), CITADEL.z + 3.2 + (i % 3) * 0.5, 40 + i); }

    // ---- Hải Môn: the Han king's island camp: pavilion tent, black-red banners ----
    const hy = landY(HAIMON.x, HAIMON.z);
    const pav = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.8, 2.0, 16), std("#efe2c6", 0.85)); pav.position.set(HAIMON.x + 1.5, hy + 1.0, HAIMON.z - 4.5); pav.castShadow = true; this.root.add(pav);
    const pavRoof = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.8, 16), std("#9a2a24", 0.7)); pavRoof.position.set(HAIMON.x + 1.5, hy + 2.9, HAIMON.z - 4.5); pavRoof.castShadow = true; this.root.add(pavRoof);
    this.kingFlag = pole(HAIMON.x - 2.5, HAIMON.z - 2, 5.2, "#1b1718", 1.2, 1.9);
    pole(HAIMON.x + 4.5, HAIMON.z + 0.5, 4.4, "#9a2a24");
    for (let i = 0; i < 5; i++) this.landMob(i % 2 ? MOB.han : MOB.han2, HAIMON.x - 4 + i * 1.6, HAIMON.z - 1.5 - (i % 2) * 0.8, 50 + i);
    // two moored Han reserve ships off the island
    for (let i = 0; i < 2; i++) { const s = new Ship(true, 90 + i); s.g.name = "reserve"; s.g.userData = { x: HAIMON.x - 6 + i * 11, z: HAIMON.z - 12, h: 0.2 }; this.root.add(s.g); this.reserve.push(s); }

    // ---- fleets ----
    for (let i = 0; i < 6; i++) { const s = new Ship(true, 40 + i); this.fleet.push(s); this.root.add(s.g); }
    for (let i = 0; i < 5; i++) { const s = new Ship(false, 60 + i); this.boats.push(s); this.root.add(s.g); }
    this.envoyBoat = new Ship(false, 77); this.root.add(this.envoyBoat.g);
  }
  reserve: Ship[] = []; landMobs: Mob[] = [];
  landMob(v: number, x: number, z: number, seed: number) { this.landMobs.push({ m: new MobCard(this.root, kit(), v, seed, 0.8), x, y: landY(x, z), z }); }

  /** per frame: water, light, the hook/coda stake, idle mobs. `look` = camera look point, `span` = shadow box half size */
  update(f: number, cam: THREE.Camera, look: THREE.Vector3, span: number): { water: number } {
    CAMPOS.copy(cam.position);
    const water = waterAt(f);
    this.water.position.y = water;
    // underwater: murky teal fog + background
    const under = cam.position.y < water - 0.05 && Math.abs(cam.position.z) < RIVER_HALF + 3;
    const fog = this.scene.fog as THREE.Fog;
    if (under) { fog.color.copy(this.underFog); fog.near = 1; fog.far = 22; (this.scene.background as THREE.Color).copy(this.underFog); this.sky.visible = false; }
    else { fog.color.copy(this.skyFog); fog.near = 70; fog.far = 230; (this.scene.background as THREE.Color).copy(this.skyFog); this.sky.visible = true; }
    this.waterMat.opacity = under ? 0.55 : 0.86;
    // sun: shadow box follows the look point
    this.sun.position.copy(look).add(V(-22, 30, 26)); this.sun.target.position.copy(look);
    const sc = this.sun.shadow.camera as THREE.OrthographicCamera;
    if (sc.right !== span) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 120; sc.updateProjectionMatrix(); }
    // the hook stake is driven down one blow every 18 frames during beat 1; the coda stake from T.drive
    const blows = (f0: number, f1: number) => Math.min(Math.max(0, Math.floor((f - f0) / 18)), Math.floor((f1 - f0) / 18));
    this.hookStake.position.y = 0.6 - 0.07 * blows(T.hammer0 + 9, T.crewOut);
    this.newStake.visible = f >= T.coda - 40;
    this.newStake.position.y = 0.4 - 0.04 * blows(T.drive - 20, T.drive + 140);
    // idle mobs and flags (nobody frozen)
    for (const p of this.landMobs) p.m.set(f, p.x, p.y, p.z, CAMPOS);
    this.campFlags.forEach((fl, k) => (fl.rotation.y = 0.35 * Math.sin(f * 0.13 + k)));
    this.kingFlag.rotation.y = 0.35 * Math.sin(f * 0.11);
    this.reserve.forEach((s) => s.set(f, s.g.userData.x, s.g.userData.z, Math.PI * 0.8, Math.max(water, -1)));
    return { water };
  }
}
