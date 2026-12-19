// "Bạch Đằng 938" — diorama look (paper-cutout cast in a warm toy estuary), 1080x1920, 30 fps.
// One model holds every place; the camera glides inside a place and dips to black between places. Keyed on words.
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass, noInkFallback } from "./ink";
import { GradeEffect, GRADES, GRADE_STRENGTH } from "./grade";
import { World, Ship, ease, seg, landY, waterAt } from "./world";
import { Card } from "./chars";
import { INK, Outfit, Expr, FrontOpts, Prop } from "./toon";
import { LensBlur } from "./lensblur";
import { CHAR } from "./shade";
import { T, DURATION, beatStart, CAMP, CITADEL, HAIMON, STAKE_X0 } from "./story";

export const BACHDANG_FRAMES = DURATION;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const B = beatStart;
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** piecewise eased track through [frame, value] keys */
const track = (f: number, keys: [number, number][]) => {
  if (f <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [f0, v0] = keys[i], [f1, v1] = keys[i + 1];
    if (f < f1) return lerp(v0, v1, ease((f - f0) / (f1 - f0)));
  }
  return keys[keys.length - 1][1];
};
const at = <X,>(f: number, seq: [number, X][]) => { let e = seq[0][1]; for (const [k, x] of seq) if (f >= k) e = x; return e; };

// ---------------- cast ----------------
const SK = "#f0cfa8";
const NQ: Outfit = { jacket: "#8e2a24", pants: "#3a2d26", boots: INK, hat: "hair", hairdo: "bun", hair: "#1d1611", beard: "#2a1e16", sword: true, sash: "#d9b24a", build: "stout", skin: SK, belt: null };
const NQ_KING: Outfit = { ...NQ, hat: "mien", cap: "#a82a22", band: "#e8c45a", jacket: "#b3302a", sash: "#e8c45a" };
const GEN1: Outfit = { jacket: "#5b6b3a", pants: "#3b3328", boots: INK, hat: "helm", plume: "#c3302b", spear: true, build: "adult", skin: SK, belt: null };
const GEN2: Outfit = { jacket: "#3a5a7a", pants: "#3b3328", boots: INK, hat: "helm", plume: "#c3302b", spear: true, build: "tall", skin: SK, belt: null };
const KCT: Outfit = { jacket: "#3c5a4a", pants: "#2a2a2a", boots: INK, hat: "hair", hairdo: "bun", hair: "#1d1611", moustache: "#2a1e16", sword: true, build: "tall", skin: SK, belt: null };
const DDN: Outfit = { jacket: "#8a6a2a", pants: "#3a3026", boots: INK, hat: "hair", hairdo: "bun", hair: "#8a8a8a", beard: "#9a9a9a", build: "stout", skin: SK, belt: null };
const ENVOY: Outfit = { jacket: "#6a5a4a", pants: "#3a3026", boots: INK, hat: "caping", build: "adult", skin: SK, belt: null };
const KING: Outfit = { jacket: "#1f1c24", pants: "#2a2228", boots: INK, hat: "mien", cap: "#1d1a20", band: "#c0353a", beard: "#2a2420", sash: "#9a2a24", buttons: "#e8c45a", build: "stout", skin: SK, belt: null };
const PRINCE: Outfit = { jacket: "#9a2a24", pants: "#2a2228", boots: INK, hat: "helm", plume: "#1b1718", build: "adult", skin: SK, belt: null };
const SAILOR = (j: string): Outfit => ({ jacket: j, pants: "#2a2228", boots: INK, hat: "cap", cap: "#1b1718", build: "adult", skin: SK, belt: null });
const DIGGER = (j: string): Outfit => ({ jacket: j, pants: "#4a3a2a", boots: INK, hat: "caping", build: "adult", skin: SK, belt: null });
const GUARD: Outfit = { jacket: "#7d2a24", pants: "#2a2228", boots: INK, hat: "helm", plume: "#1b1718", spear: true, build: "adult", skin: SK, belt: null };
const THD: Outfit = { jacket: "#3a4a7a", pants: "#2a2a34", boots: INK, hat: "helm", plume: "#d8302f", bigBeard: "#3a2a1e", sword: true, build: "stout", skin: SK, hbelt: "#6e4524", skirt: "#a82a22", skirtTrim: "#f2efe6", belt: null };

// ---------------- the fleet and the light boats (positions are functions of the frame) ----------------
const LEAD = (f: number) => track(f, [[0, 105], [T.sail0, 105], [B(5) + 40, 42], [T.dart, 34], [T.chase, 33], [T.deep + 40, -14], [T.turn, -15]]);
const fleetPose = (f: number, i: number) => {
  const row = Math.floor(i / 2), col = i % 2;
  const z0 = (col ? 1 : -1) * 4.2 + row * 0.7;
  let x = LEAD(f) + row * 9;
  let heading = Math.PI;
  const tTurn = clamp01((f - T.turn - i * 3) / 30);
  heading = Math.PI - (col ? -1 : 1) * Math.PI * ease(tTurn);
  const stop = STAKE_X0 + 0.4 + (i % 2) * 0.9;
  const zFinal = -9 + i * 3.6; // the fleet fans out across the mouth as it runs
  const xHold = LEAD(T.turn) + row * 9;
  const run = clamp01((f - T.turn - 12 - i * 4) / (T.hit + 8 - T.turn - 12));
  if (f > T.turn) x = lerp(xHold, stop, run * run);
  const stuck = f > T.hit + 8 + i * 4 ? 1 : 0;
  const pitch = 0.1 * seg(f, T.hit + 8 + i * 4, T.hit + 20 + i * 4) * stuck;
  const roll = (col ? 1 : -1) * (0.05 * seg(f, T.pierce, T.pierce + 20) + 0.16 * seg(f, T.sink + i * 6, T.sink + 70 + i * 6));
  const sink = 0.8 * seg(f, T.sink + i * 6, T.sink + 90 + i * 6);
  const moving = (f > T.sail0 && f < T.dart) || (f > T.chase && f < T.deep + 40) || (f > T.turn && run < 1);
  const z = f > T.turn ? lerp(z0, zFinal, ease(run)) : z0;
  return { x, z, heading, pitch, roll, sink, moving };
};
const boatPose = (f: number, j: number) => {
  const z = -8 + j * 2.4;
  const x = track(f, [[0, 3 + j * 1.8], [T.dart, 3 + j * 1.8], [T.flee, 27 - j * 1.2], [T.flee + 14, 26 - j * 1.2], [T.deep + 40, -30 - j * 2], [T.order, -30 - j * 2], [T.hit + 40, 4 - j * 2.5]]);
  let heading = Math.PI * 0.5;
  if (f >= T.dart) heading = 0;
  if (f >= T.flee) heading = lerp(0, Math.PI, ease((f - T.flee) / 14));
  if (f >= T.order) heading = lerp(Math.PI, Math.PI * 2, ease((f - T.order) / 14));
  const moving = (f > T.dart && f < T.deep + 40) || (f > T.order && f < T.hit + 40);
  // boat 0 comes alongside the prince's ship for the capture
  if (j === 0 && f > T.sink) {
    const s = fleetPose(f, 0), k = seg(f, T.sink, T.seized);
    return { x: lerp(x, s.x - 1.5, k), z: lerp(z, s.z + 3.0, k), heading: Math.PI * 2, moving: k < 1 };
  }
  return { x, z, heading, moving };
};

// ---------------- camera keys (frame, position, look, fov); cut = jump, fade = dip to black (location change) ----------------
type Key = { f: number; p: THREE.Vector3; l: THREE.Vector3; fov: number; cut?: boolean; fade?: boolean; lead?: boolean };
const cy = landY(CITADEL.x, CITADEL.z), hy = landY(HAIMON.x, HAIMON.z), ky = landY(CAMP.x, CAMP.z);
const HS = { x: STAKE_X0 - 1.1, z: -8.8 }; // hook stake
const NS = { x: STAKE_X0 - 2.6, z: -6.4 }; // the coda's new stake
const KEYS: Key[] = [
  // 1 hook: close on the hammering, rise to the whole field, the water floods in
  { f: 0, p: V(HS.x - 3.2, 2.9, HS.z + 6.2), l: V(HS.x, 0.8, HS.z), fov: 40 },
  { f: T.ironCap + 10, p: V(HS.x - 2.6, 3.0, HS.z + 5.0), l: V(HS.x + 0.3, 1.7, HS.z), fov: 38 },
  { f: T.field + 30, p: V(2, 15, 10), l: V(17, 0.5, -2), fov: 44 },
  { f: T.flood1, p: V(3, 16, 11), l: V(17, 1.5, -2), fov: 44 },
  // 2 the citadel: Kiều Công Tiễn strikes, the gold chest
  { f: B(2), p: V(CITADEL.x + 2, cy + 5.6, CITADEL.z + 12), l: V(CITADEL.x + 0.8, cy + 1.0, CITADEL.z + 3.5), fov: 40, cut: true, fade: true },
  { f: T.gold + 10, p: V(CITADEL.x + 3.2, cy + 5.4, CITADEL.z + 11.5), l: V(CITADEL.x + 1.8, cy + 1.0, CITADEL.z + 3.5), fov: 40 },
  { f: B(3) - 1, p: V(CITADEL.x + 4.4, cy + 5.6, CITADEL.z + 12), l: V(CITADEL.x + 3, cy + 1.0, CITADEL.z + 3.8), fov: 40 },
  // 3 Ngô Quyền marches in; then the fleet on the horizon
  { f: B(3), p: V(CITADEL.x - 1.8, cy + 5.6, CITADEL.z + 12.5), l: V(CITADEL.x - 0.6, cy + 1.0, CITADEL.z + 3.5), fov: 40, cut: true, fade: true },
  { f: T.fleetSeen - 1, p: V(CITADEL.x - 0.4, cy + 5.2, CITADEL.z + 11.5), l: V(CITADEL.x - 0.1, cy + 1.0, CITADEL.z + 3.5), fov: 40 },
  { f: T.fleetSeen, p: V(30, 7, -9), l: V(100, 3, 2), fov: 30, cut: true, fade: true },
  { f: B(4) - 1, p: V(31, 7.2, -9), l: V(100, 3.5, 2), fov: 28 },
  // 4 Hải Môn: the king points; the prince on his ship; the fleet sails into the mouth
  { f: B(4), p: V(HAIMON.x - 6, hy + 3.4, HAIMON.z + 7.5), l: V(HAIMON.x - 0.5, hy + 1.0, HAIMON.z + 0.5), fov: 40, cut: true, fade: true },
  { f: T.prince - 1, p: V(HAIMON.x - 5.2, hy + 3.2, HAIMON.z + 6.5), l: V(HAIMON.x - 0.3, hy + 1.0, HAIMON.z + 0.5), fov: 40 },
  { f: T.prince, p: V(-1.2, 4.9, 8.2), l: V(-1.8, 2.7, -0.3), fov: 38, cut: true, fade: true, lead: true },
  { f: T.sail0 - 1, p: V(-1.6, 4.7, 7.4), l: V(-1.8, 2.7, -0.3), fov: 38, lead: true },
  { f: T.sail0, p: V(-20, 13, 22), l: V(7, 1, 0), fov: 44, cut: true, lead: true },
  { f: B(5) - 10, p: V(-24, 17, 22), l: V(5, 1, 0), fov: 44, lead: true },
  // 5 top-down over the mouth: the shoreline breathes
  { f: B(5) + 30, p: V(60, 70, 0.5), l: V(28, 0, 0), fov: 40 },
  { f: B(6) - 1, p: V(61, 72, 0.5), l: V(28, 0, 0), fov: 40 },
  // 6 on the lead ship's deck: sailors scorn the light boats upriver
  { f: B(6), p: V(-2.4, 5.0, 8.6), l: V(-2.4, 2.7, 0), fov: 38, cut: true, fade: true, lead: true },
  { f: T.lightBoats - 1, p: V(-2.8, 4.9, 8.0), l: V(-2.4, 2.7, 0), fov: 38, lead: true },
  { f: T.lightBoats, p: V(-6.5, 4.4, -0.5), l: V(-32, 1.2, -5), fov: 34, cut: true, lead: true },
  { f: T.laugh - 7, p: V(-7.0, 4.4, -0.7), l: V(-32, 1.2, -5.5), fov: 32, lead: true },
  { f: T.laugh - 6, p: V(-3.0, 4.8, 7.6), l: V(-2.4, 2.7, 0), fov: 38, cut: true, lead: true },
  { f: B(7) - 1, p: V(-3.2, 4.7, 7.0), l: V(-2.4, 2.7, 0), fov: 38, lead: true },
  // 7 the command post: Ngô Quyền's line
  { f: B(7), p: V(CAMP.x + 5, ky + 3.4, CAMP.z + 9), l: V(CAMP.x, ky + 0.9, CAMP.z + 1.2), fov: 40, cut: true, fade: true },
  { f: B(8) - 1, p: V(CAMP.x + 3.5, ky + 3.0, CAMP.z + 7.2), l: V(CAMP.x, ky + 1.0, CAMP.z + 1.4), fov: 38 },
  // 8 under the water: the stake tips in the murk
  { f: B(8), p: V(11, 1.9, 4), l: V(17, 2.7, 0), fov: 46, cut: true, fade: true },
  { f: B(9) - 1, p: V(12.6, 2.1, 2.2), l: V(17, 2.9, -0.5), fov: 44 },
  // 9 the mouth, along the river: the light boats dart out, turn and flee
  { f: B(9), p: V(-14, 11, 9), l: V(24, 2, -2), fov: 40, cut: true, fade: true },
  { f: T.flee + 20, p: V(-16, 11.5, 10), l: V(18, 2, -2), fov: 42 },
  { f: B(10) - 1, p: V(-18, 12, 10), l: V(10, 2, -2), fov: 44 },
  // 10 from under the water: the hulls glide over the tips; then the fleet deep in the river
  { f: B(10), p: V(11.0, 1.5, -0.5), l: V(17, 4.2, -4.2), fov: 50, cut: true, fade: true },
  { f: T.deep - 1, p: V(10.4, 1.5, -0.8), l: V(15, 4.2, -4.2), fov: 50 },
  { f: T.deep, p: V(32, 13, 12), l: V(-6, 2, -1), fov: 42, cut: true, fade: true },
  { f: B(11) - 1, p: V(30, 13.5, 13), l: V(-10, 2, -1), fov: 42 },
  // 11 just above the water: the level drops, the first tips break the surface
  { f: B(11), p: V(10.5, 5.6, 6.5), l: V(17, 3.0, -0.5), fov: 38, cut: true, fade: true },
  { f: B(12) - 1, p: V(11.2, 5.0, 5.6), l: V(17, 2.6, -0.5), fov: 38 },
  // 12 crane up: the whole field between the fleet and the sea
  { f: T.forest + 10, p: V(2, 24, 22), l: V(12, 0, -2), fov: 46 },
  { f: B(13) - 1, p: V(0, 28, 24), l: V(10, 0, -1), fov: 46 },
  // 13 meanwhile at Hải Môn
  { f: B(13), p: V(HAIMON.x - 5.5, hy + 3.2, HAIMON.z + 7.5), l: V(HAIMON.x - 0.5, hy + 1.0, HAIMON.z + 0.5), fov: 40, cut: true, fade: true },
  { f: B(14) - 1, p: V(HAIMON.x - 4.5, hy + 3.0, HAIMON.z + 6.5), l: V(HAIMON.x - 0.5, hy + 1.0, HAIMON.z + 0.5), fov: 38 },
  // 14 the order at the post; glide out over the river as the fleet turns and runs onto the stakes
  { f: B(14), p: V(CAMP.x + 5, ky + 3.4, CAMP.z + 9), l: V(CAMP.x + 0.3, ky + 0.9, CAMP.z + 1.2), fov: 40, cut: true, fade: true },
  { f: T.order + 12, p: V(CAMP.x + 4.5, ky + 3.3, CAMP.z + 8.6), l: V(CAMP.x + 0.5, ky + 0.9, CAMP.z + 1.2), fov: 40 },
  { f: T.turn - 6, p: V(-20, 15, 18), l: V(2, 1, -1), fov: 44 },
  { f: B(15) - 1, p: V(-6, 15, 20), l: V(12, 1, -1), fov: 44 },
  // 15 close on the impaled ships; the prince seized
  { f: B(15), p: V(STAKE_X0 - 12, 13, 17), l: V(STAKE_X0 + 2, 2.0, 0), fov: 42, cut: true, fade: true },
  { f: T.seized - 21, p: V(STAKE_X0 - 10, 11.5, 15), l: V(STAKE_X0 + 2, 2.0, -0.5), fov: 40 },
  { f: T.seized - 20, p: V(STAKE_X0 + 2.4, 7.6, -16), l: V(STAKE_X0 + 2.2, 3.0, -8.7), fov: 30, cut: true },
  { f: B(16) - 1, p: V(STAKE_X0 + 2.4, 7.5, -15.5), l: V(STAKE_X0 + 2.2, 3.1, -8.7), fov: 30 },
  // 16 Hải Môn: the king weeps and turns back
  { f: B(16), p: V(HAIMON.x - 5, hy + 3.1, HAIMON.z + 7), l: V(HAIMON.x - 0.5, hy + 1.0, HAIMON.z + 0.5), fov: 38, cut: true, fade: true },
  { f: B(17) - 1, p: V(HAIMON.x - 4, hy + 2.9, HAIMON.z + 6), l: V(HAIMON.x - 0.3, hy + 1.0, HAIMON.z + 0.5), fov: 36 },
  // 17 Cổ Loa: the coronation; pull up to the ring walls on "Cổ Loa"
  { f: B(17), p: V(CITADEL.x, cy + 5.0, CITADEL.z + 15), l: V(CITADEL.x, cy + 1.3, CITADEL.z + 3.5), fov: 40, cut: true, fade: true },
  { f: T.crowned + 30, p: V(CITADEL.x, cy + 4.6, CITADEL.z + 13.5), l: V(CITADEL.x, cy + 1.4, CITADEL.z + 3.5), fov: 38 },
  { f: B(18) - 1, p: V(CITADEL.x + 4, cy + 30, CITADEL.z + 30), l: V(CITADEL.x, cy, CITADEL.z), fov: 44 },
  // 18 the coda: the mud flats again, a new stake, Trần Hưng Đạo on the bank; ends near frame 0 (loop)
  { f: B(18), p: V(NS.x - 2.4, 3.6, NS.z + 8.5), l: V(NS.x + 0.5, 0.5, NS.z - 3.5), fov: 42, cut: true, fade: true },
  { f: T.tran - 4, p: V(NS.x - 2.2, 3.7, NS.z + 8.2), l: V(NS.x + 0.5, 0.7, NS.z - 4), fov: 42 },
  { f: T.tran + 16, p: V(NS.x - 2.4, 6.4, -9.0), l: V(NS.x - 1.2, 6.2, -14.6), fov: 38 },
  { f: T.drive - 2, p: V(NS.x - 2.5, 6.4, -8.8), l: V(NS.x - 1.2, 6.3, -14.6), fov: 38 },
  { f: DURATION, p: V(NS.x - 3.2, 2.9, NS.z + 6.2), l: V(NS.x, 0.8, NS.z), fov: 40 },
];
const FADES = KEYS.filter((k) => k.fade).map((k) => k.f);
const fadeAt = (f: number) => FADES.reduce((m, c) => Math.max(m, 1 - Math.abs(f - c) / 8), 0);
const leadAnchor = (f: number) => { const s = fleetPose(f, 0); return V(s.x, waterAt(f) - 0.75, s.z); };
const keyAt = (k: Key, f: number) => (k.lead ? { p: k.p.clone().add(leadAnchor(f)), l: k.l.clone().add(leadAnchor(f)) } : { p: k.p.clone(), l: k.l.clone() });
const camAt = (f: number) => {
  let i = 0; while (i < KEYS.length - 2 && f >= KEYS[i + 1].f) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  const A = keyAt(a, f), Bk = keyAt(b, f);
  if (f <= a.f) return { ...A, fov: a.fov };
  if (b.cut || f >= b.f) return f >= b.f ? { ...Bk, fov: b.fov } : { ...A, fov: a.fov, ...hold(a, b, f) };
  const t = ease((f - a.f) / (b.f - a.f));
  return { p: A.p.lerp(Bk.p, t), l: A.l.lerp(Bk.l, t), fov: a.fov + (b.fov - a.fov) * t };
};
/** before a cut the camera keeps drifting slowly on its own key (nobody frozen, not even the lens) */
function hold(a: Key, b: Key, f: number) {
  const A = keyAt(a, f), t = (f - a.f) / Math.max(1, b.f - a.f);
  const drift = A.l.clone().sub(A.p).multiplyScalar(0.04 * t);
  return { p: A.p.add(drift), l: A.l };
}

// ---------------- post ----------------
type Post = { ink: boolean; lens: boolean; bloom: boolean; grade: boolean };
const toggles = (): Post => ({ ink: true, lens: true, bloom: true, grade: true, ...((getInputProps() as { post?: Partial<Post> }).post ?? {}) });
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 0.5, luminanceThreshold: 1.0, luminanceSmoothing: 0.2, mipmapBlur: true, levels: 6, radius: 0.6 });
  const mip = b.mipmapBlurPass, setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};
const fwd = new THREE.Vector3();

type Act = { show: boolean; x: number; z: number; y?: number; o?: FrontOpts; scale?: number };
const idle = (f: number, seed: number): FrontOpts => ({ lean: Math.sin(f * 0.07 + seed) * 1.5, headTilt: Math.sin(f * 0.1 + seed * 2) * 3, blink: (f + seed * 23) % 80 > 76 ? 1 : 0, seed, drag: Math.sin(f * 0.09 + seed) * 2 });
const armK = (f: number, since: number) => Math.min(1, Math.max(0, (f - since) / 6));

const Inner: React.FC = () => {
  const f = useCurrentFrame();
  const { camera, scene, gl } = useThree();
  const on = useMemo(toggles, []);
  const world = useMemo(() => new World(gl, scene), [gl, scene]);
  const cast = useMemo(() => {
    const mk = (o: Outfit) => new Card(world.root, o, "plain");
    return { nq: mk(NQ), g1: mk(GEN1), g2: mk(GEN2), kct: mk(KCT), ddn: mk(DDN), envoy: mk(ENVOY), king: mk(KING), prince: mk(PRINCE),
      s1: mk(SAILOR("#2a2530")), s2: mk(SAILOR("#7d2a24")), d1: mk(DIGGER("#7b5a3a")), d2: mk(DIGGER("#5b6b3a")), guard: mk(GUARD), thd: mk(THD) };
  }, [world]);
  const fx = useMemo(() => ({
    ink: new InkPass(scene, camera as THREE.PerspectiveCamera),
    lens: new LensBlur({ maxCoC: 24, nearScale: 1.2 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    grade: new GradeEffect(GRADES.day, GRADE_STRENGTH.day),
  }), [scene, camera]);
  const post = useMemo(() => {
    const passes: [boolean, object][] = [[on.ink, fx.ink], [on.lens, fx.lens.pre], [on.lens, fx.lens.main], [on.bloom, fx.bloom], [true, fx.tone], [on.grade, fx.grade]];
    return (
      <EffectComposer multisampling={4}>
        {passes.filter(([u]) => u).map(([, o], i) => <primitive key={i} object={o} dispose={null} />)}
      </EffectComposer>
    );
  }, [fx, on]);

  // ---- camera ----
  const cam = camera as THREE.PerspectiveCamera;
  const c = camAt(f);
  cam.position.copy(c.p); cam.lookAt(c.l);
  cam.fov = c.fov; cam.near = 0.15; cam.far = 500; cam.updateProjectionMatrix();
  const dist = c.p.distanceTo(c.l);
  const { water } = world.update(f, cam, c.l, Math.min(60, Math.max(14, dist * 0.9)));
  CHAR.uCharTint.value.set(1, 0.98, 0.95); CHAR.uCharShade.value = 0.84;
  noInkFallback(world.root);

  // ---- ships ----
  const coda = f >= T.coda - 20;
  world.fleet[0].pegs.forEach((p) => (p.m.mesh.visible = false));
  world.fleet[0].strike(seg(f, T.pierce + 10, T.pierce + 40));
  world.fleet.forEach((s, i) => {
    const p = fleetPose(f, i);
    s.g.visible = !coda;
    s.set(f, p.x, p.z, p.heading, water, p.roll, p.pitch, p.sink, p.moving ? 1 : 0);
  });
  world.boats.forEach((s, j) => {
    const p = boatPose(f, j);
    s.g.visible = !coda && f >= B(4);
    s.set(f, p.x, p.z, p.heading, water, 0, 0, 0, p.moving ? 1.2 : 0);
  });
  // the envoy's boat: moored at the citadel landing in beat 2, sails off downstream on "cầu cứu"
  const ex = track(f, [[T.envoyGo, CITADEL.x + 6], [B(3), CITADEL.x + 26]]);
  world.envoyBoat.g.visible = f >= B(2) && f < B(3);
  world.envoyBoat.set(f, ex, -8, 0, water, 0, 0, 0, f > T.envoyGo ? 1.2 : 0);

  // ---- the cast: who is where, per frame ----
  const lead = world.fleet[0], ld = fleetPose(f, 0);
  const deckY = lead.g.position.y + lead.deck;
  // a point on the lead ship's deck (local x along the bow, z across)
  const onDeck = (lx: number, lz: number) => { const h = ld.heading; return { x: ld.x + Math.cos(h) * lx - Math.sin(h) * lz, z: ld.z + Math.sin(h) * lx + Math.cos(h) * lz }; };
  const L = (x: number, z: number) => landY(x, z);
  const hammerBlow = (f0: number) => { const t = ((f - f0) % 18) / 18; return t < 0.55 ? -0.6 + 1.6 * (t / 0.55) : 1 - 1.6 * ((t - 0.55) / 0.45); };
  const acts: [Card, Act][] = [];
  const put = (card: Card, a: Act) => acts.push([card, a]);

  // diggers: beat 1 (hook stake), coda (new stake)
  {
    const inHook = f < B(2), inCoda = f >= T.coda - 20;
    const out = seg(f, T.crewOut, T.crewOut + 70);
    const s = inCoda ? NS : HS;
    const hammering = inCoda ? f >= T.drive - 20 : f < T.crewOut;
    const dx1 = lerp(s.x - 0.9, s.x - 1.5, inHook ? out : 0), dz1 = lerp(s.z + 0.55, -15.8, inHook ? out : 0);
    const dx2 = lerp(s.x + 0.75, s.x + 0.2, inHook ? out : 0), dz2 = lerp(s.z - 0.1, -15.4, inHook ? out : 0);
    const walking = inHook && out > 0 && out < 1;
    put(cast.d1, { show: inHook || inCoda, x: dx1, z: dz1, y: Math.max(0, L(dx1, dz1)), o: { ...idle(f, 1), mode: walking ? "stroll" : "stand", phase: f / 10, facing: walking ? -1 : 1, turn: walking ? 0.6 : 0.4,
      expr: hammering ? "determined" : "content", arm: hammering ? "up" : undefined, armK: 1, prop: hammering ? ["hammer", hammerBlow(inCoda ? T.drive - 20 : 9)] as Prop : null, crouch: hammering ? 0.25 : 0 } });
    put(cast.d2, { show: inHook || inCoda, x: dx2, z: dz2, y: Math.max(0, L(dx2, dz2)), o: { ...idle(f, 2), mode: walking ? "stroll" : "stand", phase: f / 10 + 0.5, facing: walking ? -1 : -1, turn: 0.5,
      expr: hammering ? "worried" : "relief", arm: hammering ? "reach" : undefined, armK: 1, crouch: hammering ? 0.35 : 0 } });
  }
  // Trần Hưng Đạo on the bank in the coda
  put(cast.thd, { show: f >= T.coda - 20, x: NS.x - 1.2, z: -14.6, y: L(NS.x - 1.2, -14.6), o: { ...idle(f, 9), mode: "stand", expr: f >= T.tran ? "determined" : "cool", arm: f >= T.drive ? "point" : "hips", armK: armK(f, f >= T.drive ? T.drive : T.coda), facing: 1, turn: 0.4 } });

  // citadel, beats 2-3 and 17
  {
    const X = CITADEL.x, Z = CITADEL.z + 3.5, Y = L(X, Z);
    const b2 = f >= B(2) && f < B(3), b3 = f >= B(3) && f < T.fleetSeen + 8, b17 = f >= B(17) && f < B(18);
    // Dương Đình Nghệ falls on "giết"
    put(cast.ddn, { show: b2, x: X + 0.1, z: Z, y: Y, o: { ...idle(f, 3), mode: f >= T.strike + 4 ? "fall" : "stand", expr: f >= T.strike ? "shock" : "neutral", facing: 1, turn: 0.3 } });
    // Kiều Công Tiễn: strikes (beat 2), falls on "diệt" (beat 3)
    const kx = b3 ? X + 0.7 : X + 1.1;
    put(cast.kct, { show: b2 || b3, x: kx, z: Z - 0.4, y: Y, o: { ...idle(f, 4), mode: b3 && f >= T.ktFall + 3 ? "fall" : "stand",
      expr: b3 ? (f >= T.ktFall ? "terror" : "alarmed") : f >= T.strike ? "plotting" : "sly", arm: b2 && f >= T.strike - 4 && f < T.gold ? "point" : b2 && f >= T.gold ? "reach" : undefined,
      armK: armK(f, T.strike - 4), facing: -1, turn: 0.4 } });
    // the envoy takes the gold chest and walks to the landing
    const eo = seg(f, T.envoyGo, T.envoyGo + 40);
    put(cast.envoy, { show: b2, x: X + 2.2 + 3 * eo, z: Z + 0.5 + 3 * eo, y: L(X + 2.2 + 3 * eo, Z + 0.5 + 3 * eo), o: { ...idle(f, 5), mode: eo > 0 && eo < 1 ? "stroll" : "stand", phase: f / 12,
      expr: "nervous", prop: f >= T.gold ? "box" : null, arm: f >= T.gold ? "chest" : undefined, armK: armK(f, T.gold), facing: eo > 0 ? 1 : -1, turn: 0.4 } });
    // Ngô Quyền marches in (beat 3); crowned (beat 17)
    const nqx = b3 ? track(f, [[T.nqIn, X - 5], [T.ktFall - 4, X - 1.0]]) : X;
    const nqWalk = b3 && f < T.ktFall - 4;
    if (b3 || b17) {
      cast.nq.o = b17 ? NQ_KING : NQ;
      put(cast.nq, { show: true, x: nqx, z: b17 ? Z : Z + 0.3, y: Y, o: { ...idle(f, 6), mode: nqWalk ? "march" : "stand", phase: f / 11, facing: nqWalk ? 1 : 0, turn: nqWalk ? 0.6 : 0,
        expr: b17 ? (f >= T.crowned ? "content" : "determined") : "determined", arm: b17 ? (f >= T.crowned ? "fist" : "hips") : f >= T.ktFall - 4 ? "point" : undefined, armK: armK(f, b17 ? T.crowned : T.ktFall - 4) } });
      if (b17) {
        put(cast.g1, { show: true, x: X - 1.5, z: Z - 0.6, y: Y, o: { ...idle(f, 7), mode: "stand", expr: "joy", facing: 1, turn: 0.3, arm: f >= T.crowned + 6 ? "up" : undefined, armK: armK(f, T.crowned + 6) } });
        put(cast.g2, { show: true, x: X + 1.5, z: Z - 0.6, y: Y, o: { ...idle(f, 8), mode: "stand", expr: "joy", facing: -1, turn: 0.3, arm: f >= T.crowned + 10 ? "up" : undefined, armK: armK(f, T.crowned + 10) } });
      }
    }
  }
  // the command post, beats 7 and 14 (+ beat 6/12 wides see it small)
  {
    const X = CAMP.x, Z = CAMP.z + 1.4, Y = L(X, Z);
    const post = (f >= B(6) && f < B(9)) || (f >= T.ebb0 && f < B(13)) || (f >= B(14) && f < B(15));
    if (post) {
      cast.nq.o = NQ;
      const talking = f >= T.nqLine - 30 && f < B(8) - 4;
      put(cast.nq, { show: true, x: X, z: Z, y: Y, o: { ...idle(f, 6), mode: "stand", expr: f >= B(14) ? (f >= T.order ? "yell" : "determined") : talking ? "smirk" : "cool",
        talk: talking || (f >= T.order - 4 && f < T.order + 20) ? 0.5 + 0.5 * Math.sin(f * 1.3) : 0, arm: f >= T.order - 2 && f < B(15) ? "point" : "hips", armK: armK(f, f >= T.order - 2 ? T.order - 2 : B(7)), facing: 1, turn: 0.2 } });
      put(cast.g1, { show: true, x: X - 1.3, z: Z - 0.9, y: L(X - 1.3, Z - 0.9), o: { ...idle(f, 7), mode: "stand", expr: talking ? "smirk" : f >= T.order ? "yell" : "stern", facing: 1, turn: 0.3 } });
      put(cast.g2, { show: true, x: X + 1.3, z: Z - 1.1, y: L(X + 1.3, Z - 1.1), o: { ...idle(f, 8), mode: "stand", expr: talking ? "grin" : f >= T.order ? "determined" : "stern", facing: -1, turn: 0.3,
        arm: f >= T.order ? "up" : undefined, armK: armK(f, T.order) } });
    }
  }
  // Hải Môn: the king (beats 4, 13, 16) + a guard
  {
    const X = HAIMON.x - 0.5, Z = HAIMON.z + 0.5, Y = L(X, Z);
    const here = (f >= B(4) && f < T.prince + 8) || (f >= B(13) && f < B(14)) || (f >= B(16) && f < B(17));
    const walkOff = seg(f, T.retreat, T.retreat + 60);
    put(cast.king, { show: here, x: X + 4 * walkOff, z: Z - 3 * walkOff, y: L(X + 4 * walkOff, Z - 3 * walkOff), o: { ...idle(f, 10), mode: walkOff > 0 && walkOff < 1 ? "stroll" : "stand", phase: f / 13,
      expr: f >= B(16) ? (f >= T.weep ? "cry" : "shock") : f >= B(13) ? "smug_content" : "smug", arm: f >= B(16) ? (f >= T.weep ? "chest" : undefined) : f >= T.kingPoint && f < B(13) ? "point" : "hips",
      armK: armK(f, f >= B(16) ? T.weep : f >= B(13) ? B(13) : T.kingPoint), facing: walkOff > 0 ? 1 : 1, turn: walkOff > 0 ? 0.7 : 0.3 } });
    put(cast.guard, { show: here, x: X + 1.9, z: Z - 1.2, y: L(X + 1.9, Z - 1.2), o: { ...idle(f, 11), mode: "stand", expr: f >= T.weep ? "worried" : "stern", facing: -1, turn: 0.3 } });
  }
  // the lead ship's deck: the prince (beats 4, 6, 10, 15) and two sailors (beat 6)
  {
    const onShip = (f >= T.prince - 2 && f < T.sail0 + 4) || (f >= B(6) && f < B(7)) || (f >= T.deep && f < B(11)) || (f >= B(15) && f < B(16));
    const p0 = onDeck(1.8, 0.3), p1 = onDeck(3.5, -0.6), p2 = onDeck(3.3, 0.8);
    const seized = f >= T.seized;
    put(cast.prince, { show: onShip, x: p0.x, z: p0.z, y: deckY, o: { ...idle(f, 12), mode: "stand", facing: -1, turn: 0.3,
      expr: f >= B(15) ? (seized ? "terror" : "fear") : f >= B(6) ? "laugh" : "smug", arm: seized ? "up" : f >= B(6) && f < B(7) ? "point" : "hips", armK: armK(f, seized ? T.seized : B(6)),
      talk: f >= T.laugh && f < B(7) ? 0.5 + 0.5 * Math.sin(f * 1.1) : 0 } });
    const b6 = f >= B(6) && f < B(7);
    const laughing = f >= T.lightBoats;
    put(cast.s1, { show: b6, x: p1.x, z: p1.z, y: deckY, o: { ...idle(f, 13), mode: "stand", expr: laughing ? "laugh_xd" : "smirk", arm: laughing ? "fold" : "hips", armK: 1, facing: -1, turn: 0.3,
      lean: laughing ? 6 * Math.sin(f * 0.5) : 0, talk: laughing ? 0.5 + 0.5 * Math.sin(f * 1.4) : 0 } });
    put(cast.s2, { show: b6, x: p2.x, z: p2.z, y: deckY, o: { ...idle(f, 14), mode: "stand", expr: laughing ? "laugh" : "smug", arm: laughing ? "point" : "hips", armK: armK(f, T.lightBoats), facing: -1, turn: 0.3,
      lean: laughing ? 5 * Math.sin(f * 0.45 + 1) : 0 } });
  }

  // draw everyone listed, hide the rest
  const shown = new Set<Card>();
  for (const [card, a] of acts) {
    if (!a.show) continue;
    shown.add(card);
    card.mesh.visible = true;
    card.draw(a.o ?? {});
    card.place(a.x, a.z, cam, a.scale ?? 0.82, a.y ?? 0);
  }
  for (const card of Object.values(cast)) if (!shown.has(card)) card.mesh.visible = false;

  // ---- thin-lens focus on the look point ----
  cam.getWorldDirection(fwd);
  fx.lens.focus = Math.max(0.3, c.l.clone().sub(cam.position).dot(fwd));
  fx.lens.cInf = dist > 40 ? 0 : dist > 20 ? 5 : dist > 10 ? 10 : 13;

  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const withAudio = () => (getInputProps() as { audio?: boolean }).audio !== false;
const Fade: React.FC = () => { const f = useCurrentFrame(); const o = fadeAt(f); return o > 0 ? <AbsoluteFill style={{ background: "#000", opacity: o }} /> : null; };
export const BachDang: React.FC = () => (
  <AbsoluteFill style={{ background: "#e9d2ac" }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows="soft"
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }} camera={{ fov: 40, near: 0.15, far: 500 }}>
      <Inner />
    </ThreeCanvas>
    <Fade />
    {withAudio() && <Audio src={staticFile("bachdang/voice.wav")} />}
  </AbsoluteFill>
);
