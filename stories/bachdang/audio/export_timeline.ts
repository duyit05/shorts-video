// usage: npx tsx stories/bachdang/audio/export_timeline.ts  (writes timeline.json next to this file from story.ts)
import fs from "node:fs";
import { T, DURATION, beatStart, FPS } from "../../../src/videos/bachdang/story";
const beats: number[] = [];
for (let b = 1; b <= 18; b++) beats.push(beatStart(b));
fs.writeFileSync(new URL("./timeline.json", import.meta.url), JSON.stringify({ fps: FPS, duration: DURATION, T, beats }, null, 1));
console.log("timeline.json:", DURATION, "frames,", Object.keys(T).length, "events");
