// "How You Invented the Lightbulb" — shot plan. Every event is anchored on a word of the voice-over
// (stories/lightbulb/voice/words.json), so a new voice take re-times the picture by itself.
import words from "../../../stories/lightbulb/voice/words.json";

export const FPS = 30;
type Word = { w: string; s: number; e: number; beat: number };
const WORDS = words as Word[];
// keep letters with diacritics (Vietnamese voice-over): drop only punctuation
const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** start frame of the first `word` spoken at or after frame `after` (throws on a typo so a bad anchor never ships) */
export const w = (word: string, after = 0): number => {
  const hit = WORDS.find((x) => norm(x.w) === norm(word) && Math.round(x.s * FPS) >= after);
  if (!hit) throw new Error(`story.ts: word "${word}" not found after frame ${after}`);
  return Math.round(hit.s * FPS);
};
/** end frame of that word */
export const we = (word: string, after = 0): number => {
  const hit = WORDS.find((x) => norm(x.w) === norm(word) && Math.round(x.s * FPS) >= after);
  if (!hit) throw new Error(`story.ts: word "${word}" not found after frame ${after}`);
  return Math.round(hit.e * FPS);
};
export const beatStart = (b: number) => Math.round(WORDS.find((x) => x.beat === b)!.s * FPS);

/** total length: the voice plus a short tail for the music to resolve on the last frame */
export const DURATION = Math.round(WORDS[WORDS.length - 1].e * FPS) + 24;

// ---- bench stations (x on the workbench; bench top at BENCH_Y) ----
export const BENCH_Y = 0.9;
export const ST = { torch: -1.5, arc: -0.75, thread: 0, bamboo: 0.75, tung: 1.5 } as const;
export const DOOR_X = 2.75, SWITCH_X = 1.82;

// ---- event frames (one line per story event, anchored on the word that causes it) ----
// Vietnamese voice-over: words repeat a lot ("than", "sáng", "cháy"), so most anchors search from their beat start.
const B = beatStart;
export const T = {
  // 1 hook: the torch flares on "châm lửa", "đuốc" = hero beat
  torchLight: w("lửa") - 4,
  torchName: w("đuốc"),
  // 2 smoke on "khói", drips on "nhỏ giọt", the curtain catches on "rèm", flames out by the next beat
  smoke: w("khói", B(2)),
  drips: w("nhỏ", B(2)),
  curtain: w("rèm", B(2)),
  curtainOut: B(3) + 10,
  // 3 battery + rods slide in on "thanh than", the arc snaps on "tia lửa", hero angle on "đèn hồ quang"
  arcIn: w("thanh", B(3)) - 6,
  arcOn: w("tia", B(3)),
  arcName: w("đèn", B(3)),
  // 4 rods shorten on "cháy mòn", glare on "gắt", arc dies after "phố"
  rodsBurn: w("cháy", B(4)),
  harsh: w("gắt", B(4)),
  arcOff: we("phố", B(4)) + 4,
  // 5 thread rig slides up on "sợi than", glows on "phát sáng"
  threadIn: w("sợi", B(5)) - 8,
  threadGlow: w("phát", B(5)),
  // 6 flash on "cháy rụi", snapped on "ngay lập tức"
  threadBurn: w("cháy", B(6)),
  threadGone: w("ngay", B(6)) + 6,
  // 7 new thread rises on "nhốt", the dome drops on "thủy tinh", pump strokes from "hút" to "ra ngoài"
  thread2In: w("nhốt", B(7)) - 10,
  domeDrop: w("thủy", B(7)) - 6,
  domeDown: w("thủy", B(7)) + 8,
  pump0: w("hút", B(7)),
  pump1: we("ngoài", B(7)) + 70,
  // 8 twist: air dots gone after "không còn không khí", the thread glows steady on "chẳng còn gì"
  airGone: we("khí", B(8)) + 10,
  steadyGlow: w("chẳng", B(8)),
  // 9 "Thông minh đấy." smug; glass blackens on "làm thủy tinh đen sì"
  clever: w("thông", B(9)),
  blacken0: w("làm", B(9)),
  blacken1: w("sì", B(9)) + 18,
  // 10 bamboo chars on "nung tre", bulb rises on "thành than", glows on "sáng", clock spins on "hơn một nghìn giờ"
  bake: w("nung", B(10)),
  charred: w("than", B(10)),
  bulbIn: w("than", B(10)) - 4,
  bulbGlow: w("sáng", B(10)),
  clock0: w("hơn", B(10)),
  clock1: we("giờ", B(10)) + 6,
  // 11 dial up on "vặn sáng", the bamboo breaks on "đứt vụn"
  dial: w("vặn", B(11)),
  bambooBreak: w("đứt", B(11)),
  // 12 tungsten bulb rises on "thay", blazes on "vonfram"
  tungIn: w("thay", B(12)) - 4,
  tungOn: w("vonfram", B(12)),
  // 13 cosy: room glow on "ánh sáng lúc nửa đêm", switch on "công tắc", cartel walks in on "liên minh", fine on "phạt"
  midnight: w("ánh", B(13)),
  switchOn: w("công", B(13)) + 6,
  cartelIn: w("liên", B(13)) - 10,
  fine: w("phạt", B(13)),
  // 14 payoff pull-back on "bóng đèn"
  payoff: B(14),
  built: w("bóng", B(14)),
};
