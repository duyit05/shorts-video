// "Bạch Đằng 938" — shot plan. Every event is anchored on a word of the Vietnamese voice-over
// (stories/bachdang/voice/words.json), so a new voice take re-times the picture by itself.
import words from "../../../stories/bachdang/voice/words.json";

export const FPS = 30;
type Word = { w: string; s: number; e: number; beat: number };
const WORDS = words as Word[];
// keep letters with diacritics: drop only punctuation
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
export const DURATION = Math.round(WORDS[WORDS.length - 1].e * FPS) + 30;

// ---- the estuary model (metres). The river runs along x: the sea is at +x, inland at -x. ----
export const RIVER_HALF = 11;        // riverbed |z| < RIVER_HALF, banks rise to BANK_Y by |z| = BANK_EDGE
export const BANK_EDGE = 15, BANK_Y = 5.5;
export const STAKE_X0 = 14, STAKE_X1 = 21, STAKE_H = 3.4; // the stake field across the mouth
export const WATER_LOW = 1.2, WATER_HIGH = 4.3;
export const CAMP = { x: 8, z: -17 };       // Ngô Quyền's command post on the north bank, over the field
export const CITADEL = { x: -46, z: -30 };  // inland citadel (beats 2, 3, 17)
export const HAIMON = { x: 66, z: 26 };     // the Han king's camp on a sea island
export const SHIP_DRAFT = 0.75;

// ---- event frames (one line per story event, anchored on the word that causes it) ----
const B = beatStart;
export const T = {
  // 1 hook: hammering at low water; iron caps on "bịt sắt"; the whole field on "cắm hết"; water floods on "nước nhấn chìm"
  hammer0: 0,
  ironCap: w("bịt"),
  field: w("cắm"),
  crewOut: w("xuống", B(1)),
  flood0: w("nước", B(1)) - 4,
  flood1: we("nào", B(1)) + 4,
  // 2 citadel: Kiều Công Tiễn strikes on "giết", Đình Nghệ falls; gold chest on "vàng"; envoy sails off on "cầu cứu"
  citadel: B(2),
  strike: w("giết", B(2)),
  gold: w("vàng", B(2)),
  envoyGo: w("cầu", B(2)),
  // 3 Ngô Quyền marches in on "Ngô Quyền", Công Tiễn falls on "diệt"; the fleet shows on the horizon on "nhưng"
  nqIn: B(3) - 6,
  ktFall: w("diệt", B(3)),
  fleetSeen: w("nhưng", B(3)),
  // 4 Hải Môn: the king points on "sai", the prince on "Hoằng Tháo", the fleet sails in on "đi thuyền", into the mouth on "tiến vào"
  king: B(4),
  kingPoint: w("sai", B(4)),
  prince: w("hoằng", B(4)),
  sail0: w("đi", B(4)),
  // 5 the water slides in and out (shoreline breathes; the stakes stay hidden)
  breathe0: B(5),
  breathe1: we("ra", B(5)),
  // 6 sailors laugh at the light boats on "thuyền nhẹ", "ăn tươi nuốt sống"
  scorn: B(6),
  lightBoats: w("thuyền", B(6)),
  laugh: w("ăn", B(6)),
  // 7 Ngô Quyền's line; generals around him
  nqLine: w("hoằng", B(7)),
  // 8 under the water: the stake tips
  under: B(8),
  // 9 high water; light boats dart out on "ghẹo đánh", turn and flee on "quay đầu"
  highWater: w("lúc", B(9)),
  dart: w("ra", B(9)),
  flee: w("quay", B(9)),
  // 10 the fleet chases over the hidden field
  chase: B(10),
  overField: w("lướt", B(10)),
  deep: w("tiến", B(10)),
  // 11 the water starts dropping; the first tips show on "ló lên"
  ebb0: w("rút", B(11)),
  tips: w("ló", B(11)),
  // 12 it drops fast; the whole field on "rừng cọc"
  ebbFast: w("nước", B(12)),
  forest: w("rừng", B(12)),
  // 13 meanwhile at Hải Môn
  meanwhile: B(13),
  // 14 the order on "đánh"; boats surge; the fleet turns on "quay đầu", hits the stakes on "lao"
  order: w("đánh", B(14)),
  turn: w("quay", B(14)),
  hit: w("lao", B(14)),
  // 15 pierced on "thủng", sinking on "chìm"; the prince seized on "bắt"
  pierce: w("thủng", B(15)),
  sink: w("chìm", B(15)),
  seized: w("bắt", B(15)),
  // 16 the king weeps on "khóc", turns back on "rút về"
  weep: w("khóc", B(16)),
  retreat: w("rút", B(16)),
  // 17 coronation at Cổ Loa on "xưng vương"
  crown: B(17),
  crowned: w("xưng", B(17)),
  // 18 the stakes again: Trần Hưng Đạo on "Trần", a new stake driven on "đóng cọc"
  coda: B(18),
  tran: w("trần", B(18)),
  drive: w("đóng", B(18)),
};
