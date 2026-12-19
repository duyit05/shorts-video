// "How You Invented the Lightbulb" — diorama look (paper-cutout cast in a warm toy workshop), 1080x1920, 30 fps.
// One continuous camera that glides along the workbench from rung to rung (cuts only on impacts), keyed on words.
import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, Audio, getInputProps, staticFile, useCurrentFrame } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { EffectComposer, N8AO } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode, HueSaturationEffect, BrightnessContrastEffect, VignetteEffect } from "postprocessing";
import { World, ease, seg } from "./world";
import { Card } from "./chars";
import { INK, Outfit, Expr, FrontOpts } from "./toon";
import { LensBlur } from "./lensblur";
import { CHAR } from "./shade";
import { T, ST, DURATION, SWITCH_X, DOOR_X, beatStart } from "./story";

export const LIGHTBULB_FRAMES = DURATION;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------- cast ----------------
const INVENTOR: Outfit = { jacket: "#2f6d8f", pants: "#3b3340", boots: INK, hat: "hair", hair: "#5a3a22", glasses: true, bowtie: "#d0463a",
  build: "adult", skin: "#f3d6bd" };
const SUIT = (hat: string, extra: Partial<Outfit>): Outfit => ({ jacket: "#2b2a33", pants: "#24232b", boots: INK, hat, build: "stout", skin: "#f0d2b8", tie: "#8e1f2a", ...extra });
const CARTEL = [SUIT("tophat", { moustache: "#3a2a20", monocle: true }), SUIT("bowler", { build: "tall" }), SUIT("bowler", { moustache: "#6b6b6b" })];

// ---------------- camera keys (frame, position, look-at, fov); `cut` = jump instead of glide ----------------
type Key = { f: number; p: THREE.Vector3; l: THREE.Vector3; fov: number; cut?: boolean };
const B = beatStart;
const sx = ST;
const KEYS: Key[] = [
  // 1 hook: tight on the torch, slow push in
  { f: 0, p: V(sx.torch + 0.32, 1.5, 1.2), l: V(sx.torch - 0.05, 1.12, -0.25), fov: 40 },
  { f: T.torchName + 10, p: V(sx.torch + 0.25, 1.42, 0.95), l: V(sx.torch - 0.05, 1.12, -0.25), fov: 40 },
  // 2 rise and pan left to catch the curtain
  { f: T.curtain - 6, p: V(sx.torch + 0.2, 1.7, 1.55), l: V(sx.torch - 0.4, 1.3, -0.8), fov: 42 },
  { f: B(3) - 4, p: V(sx.torch + 0.12, 1.75, 1.6), l: V(sx.torch - 0.45, 1.3, -0.8), fov: 42 },
  // 3 glide right to the arc lamp; hero angle on "arc lamp"
  { f: T.arcIn + 4, p: V(sx.arc + 0.25, 1.5, 1.15), l: V(sx.arc - 0.05, 1.08, -0.2), fov: 40 },
  { f: T.arcName, p: V(sx.arc + 0.12, 1.3, 0.85), l: V(sx.arc - 0.02, 1.1, -0.1), fov: 38 },
  // 4 pull back as the glare floods the room
  { f: T.harsh + 10, p: V(sx.arc + 0.3, 1.75, 1.75), l: V(sx.arc - 0.05, 1.2, -0.6), fov: 42 },
  { f: B(5) - 4, p: V(sx.arc + 0.35, 1.8, 1.8), l: V(sx.arc, 1.2, -0.6), fov: 42 },
  // 5 glide to the thread, push in as it glows
  { f: T.threadIn + 14, p: V(sx.thread + 0.22, 1.45, 1.05), l: V(sx.thread - 0.02, 1.06, -0.15), fov: 38 },
  { f: T.threadGlow + 30, p: V(sx.thread + 0.1, 1.28, 0.72), l: V(sx.thread, 1.05, -0.05), fov: 36 },
  // 6 hold close for the burn (shake comes from the world)
  { f: T.threadGone + 10, p: V(sx.thread + 0.08, 1.26, 0.68), l: V(sx.thread, 1.05, -0.05), fov: 36 },
  // 7 back off to see the jar drop and the pump
  { f: T.domeDrop - 4, p: V(sx.thread + 0.22, 1.5, 1.2), l: V(sx.thread + 0.06, 1.08, -0.1), fov: 40 },
  { f: T.pump0 + 30, p: V(sx.thread + 0.25, 1.48, 1.15), l: V(sx.thread + 0.06, 1.08, -0.1), fov: 40 },
  // 8 the twist: close on the empty jar, a slow orbit
  { f: B(8) + 10, p: V(sx.thread + 0.12, 1.22, 0.62), l: V(sx.thread, 1.03, 0), fov: 34 },
  { f: T.steadyGlow + 40, p: V(sx.thread - 0.12, 1.2, 0.6), l: V(sx.thread, 1.03, 0), fov: 34 },
  // 9 "Clever." tilt up to the inventor; back down to the blackening jar
  { f: T.clever + 6, p: V(sx.thread + 0.15, 1.58, 1.15), l: V(sx.thread + 0.28, 1.38, -0.7), fov: 40 },
  { f: T.blacken0 + 10, p: V(sx.thread + 0.05, 1.3, 0.75), l: V(sx.thread, 1.04, 0), fov: 36 },
  // hold on the jar until it is fully black ("đen sì"), then glide to the oven
  { f: T.blacken1, p: V(sx.thread + 0.03, 1.3, 0.73), l: V(sx.thread, 1.04, 0), fov: 36 },
  // 10 glide to the oven and bulb; tilt to the clock on "thousand hours"
  { f: T.bake + 4, p: V(sx.bamboo + 0.15, 1.5, 1.15), l: V(sx.bamboo, 1.08, -0.2), fov: 40 },
  { f: T.clock0 + 6, p: V(sx.bamboo + 0.22, 1.52, 1.25), l: V(sx.bamboo + 0.15, 1.2, -0.6), fov: 42 },
  // 11 close on the bulb as it is pushed too far
  { f: T.dial + 8, p: V(sx.bamboo + 0.2, 1.3, 0.78), l: V(sx.bamboo + 0.13, 1.08, 0), fov: 36 },
  { f: T.bambooBreak + 14, p: V(sx.bamboo + 0.18, 1.28, 0.72), l: V(sx.bamboo + 0.13, 1.08, 0), fov: 36 },
  // 12 glide to the tungsten bulb, low hero angle on "tungsten"
  { f: T.tungIn + 8, p: V(sx.tung + 0.12, 1.45, 1.05), l: V(sx.tung, 1.08, -0.15), fov: 38 },
  { f: T.tungOn + 40, p: V(sx.tung - 0.02, 1.18, 0.72), l: V(sx.tung, 1.12, 0), fov: 36 },
  // 13 rise into the room; follow to the switch and the door
  { f: T.midnight + 20, p: V(sx.tung + 0.1, 1.9, 2.2), l: V(sx.tung - 0.1, 1.35, -0.8), fov: 44 },
  { f: T.switchOn + 6, p: V(SWITCH_X - 0.05, 1.75, 1.75), l: V(SWITCH_X + 0.1, 1.3, -1.0), fov: 44 },
  { f: T.fine + 10, p: V(DOOR_X - 0.35, 1.8, 2.15), l: V(DOOR_X - 0.3, 1.25, -1.0), fov: 44 },
  { f: T.payoff, p: V(DOOR_X - 0.45, 1.85, 2.3), l: V(DOOR_X - 0.4, 1.25, -1.0), fov: 44 },
  // 14 the big pull back: the whole bench, every rung at once
  // look point nudged right and the lens widened so the cartel by the door stays inside the safe zone
  { f: T.built + 10, p: V(4.6, 2.65, 2.95), l: V(1.3, 0.95, -0.95), fov: 58 },
  { f: DURATION, p: V(4.8, 2.75, 3.25), l: V(1.3, 0.95, -0.95), fov: 58 },
];
// dolly every key back along its view ray (the framing was authored too tight); the payoff keys keep theirs
for (const k of KEYS) if (k.f < T.midnight) { k.p.x += 0.07; k.l.x += 0.07; }
for (const k of KEYS) if (k.fov <= 36) { k.l.x += 0.05; k.p.x += 0.05; k.p = k.l.clone().add(k.p.clone().sub(k.l).multiplyScalar(1.2)); }
for (const k of KEYS) if (k.f < T.built) k.p = k.l.clone().add(k.p.clone().sub(k.l).multiplyScalar(1.55));
/** cardinal spline through the keys (non-uniform times), cuts jump */
const camAt = (f: number) => {
  let i = 0; while (i < KEYS.length - 2 && f >= KEYS[i + 1].f) i++;
  const a = KEYS[i], b = KEYS[i + 1];
  if (f <= a.f) return { p: a.p.clone(), l: a.l.clone(), fov: a.fov };
  if (f >= b.f) return { p: b.p.clone(), l: b.l.clone(), fov: b.fov };
  const t = ease((f - a.f) / (b.f - a.f));
  return { p: a.p.clone().lerp(b.p, t), l: a.l.clone().lerp(b.l, t), fov: a.fov + (b.fov - a.fov) * t };
};

// ---------------- inventor blocking: x behind the bench, walking between stations ----------------
const INV_Z = -0.52;
const INV_X: [number, number][] = [
  [0, sx.torch + 0.22], [T.arcIn - 26, sx.torch + 0.22], [T.arcIn - 2, sx.arc + 0.22], [T.threadIn - 24, sx.arc + 0.22], [T.threadIn - 2, sx.thread + 0.22],
  [T.bake - 28, sx.thread + 0.22], [T.bake - 6, sx.bamboo - 0.24], [T.tungIn - 22, sx.bamboo - 0.24], [T.tungIn, sx.tung + 0.22],
  [T.midnight + 6, sx.tung + 0.22], [T.switchOn - 6, SWITCH_X - 0.12], [DURATION, SWITCH_X - 0.12],
];
const invX = (f: number) => {
  let i = 0; while (i < INV_X.length - 2 && f >= INV_X[i + 1][0]) i++;
  const [f0, x0] = INV_X[i], [f1, x1] = INV_X[i + 1];
  const t = Math.min(1, Math.max(0, (f - f0) / (f1 - f0)));
  return { x: x0 + (x1 - x0) * ease(t), walking: x0 !== x1 && t > 0 && t < 1, dir: Math.sign(x1 - x0) };
};
const at = <X,>(f: number, seq: [number, X][]) => { let e = seq[0][1]; for (const [k, x] of seq) if (f >= k) e = x; return e; };
const INV_EXPR: [number, Expr][] = [
  [0, "determined"], [T.torchName - 4, "smug"], [T.smoke, "worried"], [T.curtain, "terror"], [B(3), "determined"], [T.arcOn, "awe"],
  [T.harsh - 4, "pained"], [T.arcOff, "thinking"], [T.threadGlow, "delighted"], [T.threadBurn + 4, "shock"], [B(7), "determined"],
  [B(8), "smug"], [T.clever, "smug_content"], [T.blacken0 + 20, "unimpressed"], [T.bake, "plotting"], [T.bulbGlow, "joy"],
  [T.dial, "smirk"], [T.bambooBreak + 2, "dazed"], [T.tungIn, "determined"], [T.tungOn + 4, "awe"], [T.midnight, "content"],
  [T.cartelIn + 10, "confused"], [T.fine, "annoyed"], [T.built - 10, "unamused"],
];
const INV_ARM: [number, FrontOpts["arm"] | undefined][] = [
  [0, "point"], [T.smoke, undefined], [T.curtain + 6, "up"], [B(3), "chest"], [T.arcOn + 6, undefined], [T.harsh - 4, "up"], [T.arcOff, "fold"],
  [T.threadIn + 8, "chest"], [T.threadBurn + 4, "up"], [B(7), "chest"], [B(8), "fold"], [T.clever, "hips"], [T.bake - 4, "chest"],
  [T.bulbGlow, "fist"], [T.dial - 4, "chest"], [T.bambooBreak + 2, "shrug"], [T.tungIn, "chest"], [T.tungOn + 4, "fist"], [T.midnight, undefined],
  [T.switchOn - 8, "chest"], [T.switchOn + 14, "hips"], [T.cartelIn + 10, undefined], [T.fine, "fold"], [T.built - 10, "shrug"],
];

// ---------------- post ----------------
type Post = { ao: boolean; lens: boolean; bloom: boolean; grade: boolean };
const toggles = (): Post => ({ ao: true, lens: true, bloom: true, grade: true, ...((getInputProps() as { post?: Partial<Post> }).post ?? {}) });
const makeBloom = () => {
  const b = new BloomEffect({ blendFunction: BlendFunction.ADD, intensity: 1.1, luminanceThreshold: 0.9, luminanceSmoothing: 0.3, mipmapBlur: true, levels: 6, radius: 0.75 });
  const mip = b.mipmapBlurPass, setSize = mip.setSize.bind(mip);
  mip.setSize = (w: number, h: number) => setSize(Math.round((1920 * w) / Math.max(h, 1)), 1920);
  return b;
};
const fwd = new THREE.Vector3();

const Inner: React.FC = () => {
  const f = useCurrentFrame();
  const { camera, scene, gl } = useThree();
  const on = useMemo(toggles, []);
  const world = useMemo(() => new World(gl, scene), [gl, scene]);
  const cast = useMemo(() => ({ inv: new Card(world.root, INVENTOR, "plain"), cartel: CARTEL.map((o) => new Card(world.root, o, "plain")) }), [world]);
  const fx = useMemo(() => ({
    lens: new LensBlur({ maxCoC: 30, nearScale: 1.4 }),
    bloom: makeBloom(),
    tone: new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }),
    sat: new HueSaturationEffect({ saturation: 0.3 }),
    con: new BrightnessContrastEffect({ contrast: -0.02, brightness: 0 }),
    vig: new VignetteEffect({ offset: 0.3, darkness: 0.55 }),
  }), []);
  const post = useMemo(() => {
    const list: [boolean, object][] = [[on.bloom, fx.bloom], [true, fx.tone], [on.grade, fx.sat], [on.grade, fx.con], [on.grade, fx.vig]];
    return (
      <EffectComposer multisampling={4} autoClear={false}>
        <>
          {on.ao && <N8AO aoRadius={0.25} distanceFalloff={0.4} intensity={2.0} aoSamples={16} denoiseSamples={8} denoiseRadius={8} halfRes={false} />}
          {on.lens && <primitive object={fx.lens.pre} dispose={null} />}
          {on.lens && <primitive object={fx.lens.main} dispose={null} />}
          {list.filter(([u]) => u).map(([, o], i) => <primitive key={i} object={o} dispose={null} />)}
        </>
      </EffectComposer>
    );
  }, [fx, on]);

  const { exposure, shake } = world.update(f);
  const cam = camera as THREE.PerspectiveCamera;
  const c = camAt(f);
  if (shake > 0) c.p.add(V(Math.sin(f * 7.3) * 0.006 * shake, Math.cos(f * 9.1) * 0.006 * shake, 0));
  cam.position.copy(c.p); cam.lookAt(c.l);
  if (cam.fov !== c.fov) { cam.fov = c.fov; cam.updateProjectionMatrix(); }
  cam.near = 0.05; cam.far = 60; cam.updateProjectionMatrix();
  gl.toneMappingExposure = exposure;
  fx.con.brightness = 0.06 * (exposure - 1);
  CHAR.uCharTint.value.set(1, 0.97, 0.94); CHAR.uCharShade.value = 0.86;

  // ---- inventor ----
  const iv = invX(f);
  const arm = at(f, INV_ARM);
  const armSince = INV_ARM.reduce((s, [k]) => (f >= k ? k : s), 0);
  const leanIn = Math.max(seg(f, T.threadIn + 4, T.threadIn + 16) * (1 - seg(f, T.bake - 30, T.bake - 20)), seg(f, T.dial - 10, T.dial + 4) * (1 - seg(f, T.tungIn - 24, T.tungIn - 14)));
  cast.inv.draw({ crouch: 0.85 * leanIn, mode: iv.walking ? "stroll" : "stand", phase: f / 15, expr: at(f, INV_EXPR), arm, armK: Math.min(1, (f - armSince) / 6),
    facing: iv.walking ? (iv.dir as -1 | 1) : 0, turn: iv.walking ? 0.6 : 0, lean: Math.sin(f * 0.08) * 1.5 + 9 * leanIn, headTilt: Math.sin(f * 0.11) * 3,
    blink: f % 74 > 70 ? 1 : 0, talk: 0, seed: 5, drag: Math.sin(f * 0.09 - 0.5) * 2 });
  cast.inv.place(iv.x, INV_Z, cam, 0.9);

  // ---- the cartel: walk in through the door on "cartel", the fine on "fining" ----
  const marks: [number, number][] = [[DOOR_X - 0.5, -0.95], [DOOR_X - 0.15, -1.15], [DOOR_X + 0.2, -1.0]];
  cast.cartel.forEach((card, i) => {
    const f0 = T.cartelIn + i * 7, t = Math.min(1, Math.max(0, (f - f0) / 20));
    card.mesh.visible = f >= f0;
    // payoff: the cartel steps in toward the bench (0.6 m left) so the wide shot holds them and every rung
    const f1 = T.payoff + i * 4, t2 = Math.min(1, Math.max(0, (f - f1) / 18));
    const x = DOOR_X + (marks[i][0] - DOOR_X) * ease(t) - 0.6 * ease(t2), z = -1.9 + (marks[i][1] + 1.9) * ease(t);
    const fining = f >= T.fine && i === 0;
    const moving = (t < 1 && t > 0) || (t2 < 1 && t2 > 0);
    card.draw({ mode: moving ? "stroll" : "stand", phase: (f - f0) / 14, expr: fining ? "plotting" : i === 1 ? "smug" : "unimpressed",
      arm: fining ? "point" : i === 2 ? "fold" : "hips", armK: fining ? Math.min(1, (f - T.fine) / 6) : 1, prop: fining ? "receipt" : null,
      facing: -1, turn: 0.5, lean: Math.sin(f * 0.07 + i) * 1.5, headTilt: Math.sin(f * 0.1 + i * 2) * 3, blink: (f + i * 23) % 80 > 76 ? 1 : 0, seed: 11 + i });
    card.place(x, z, cam, 0.88);
  });

  // ---- thin-lens focus on the subject at the look point ----
  cam.getWorldDirection(fwd);
  fx.lens.focus = Math.max(0.3, c.l.clone().sub(cam.position).dot(fwd));
  fx.lens.cInf = f >= T.payoff ? 9 : 14;

  return (
    <>
      <primitive object={world.root} dispose={null} />
      {post}
    </>
  );
};

const dprOverride = () => (getInputProps() as { post?: { dpr?: number } }).post?.dpr;
const withAudio = () => (getInputProps() as { audio?: boolean }).audio !== false;
export const Lightbulb: React.FC = () => (
  <AbsoluteFill style={{ background: "#0c0f1c" }}>
    <ThreeCanvas width={1080} height={1920} {...(dprOverride() ? { dpr: dprOverride() } : {})} shadows="soft"
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance", toneMappingExposure: 1.0 }} camera={{ fov: 40, near: 0.05, far: 60 }}>
      <Inner />
    </ThreeCanvas>
    {withAudio() && <Audio src={staticFile("lightbulb/voice.wav")} />}
  </AbsoluteFill>
);
