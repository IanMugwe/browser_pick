#!/usr/bin/env node
// Generates the launch video's voiceover from src/timeline.json.
//
//   pnpm voiceover                         draft voice (macOS `say`, Samantha)
//   pnpm voiceover --voice "Ava (Premium)" --rate 175
//   pnpm voiceover --manifest-only         use your own recordings (see docs)
//
// Writes public/voiceover/<scene>-<n>.wav and public/voiceover/manifest.json
// (file -> length in seconds), and checks that every line ends before the
// next one starts and inside its scene. Commands run without a shell.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const timeline = JSON.parse(readFileSync(join(root, "src/timeline.json"), "utf8"));
const outDir = join(root, "public", timeline.voiceoverFolder);

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const voice = option("--voice", "Samantha");
const rate = option("--rate", "180");
const manifestOnly = args.includes("--manifest-only");

if (process.platform !== "darwin" && !manifestOnly) {
  console.error(
    "The draft voice uses macOS `say`. Elsewhere, add recordings and use --manifest-only.",
  );
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

function seconds(file) {
  const info = execFileSync("afinfo", [file], { encoding: "utf8" });
  const match = info.match(/estimated duration: ([\d.]+) sec/);
  if (!match) throw new Error(`Couldn't read the length of ${file}`);
  return Number(match[1]);
}

const manifest = {};
const problems = [];

for (const { scene, frames, voiceover } of timeline.launch) {
  voiceover.forEach((cue, i) => {
    const file = `${scene}-${i + 1}.wav`;
    const path = join(outDir, file);
    if (!manifestOnly) {
      const aiff = join(outDir, `${scene}-${i + 1}.aiff`);
      execFileSync("say", ["-v", voice, "-r", rate, "-o", aiff, cue.text]);
      execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@48000", aiff, path]);
      rmSync(aiff);
    }
    if (!existsSync(path)) {
      problems.push(`${file}: missing`);
      return;
    }
    const length = seconds(path);
    manifest[file] = Math.round(length * 100) / 100;
    const nextAt = voiceover[i + 1]?.at ?? frames;
    const room = (nextAt - cue.at) / timeline.fps;
    const status = length <= room ? "ok" : "TOO LONG";
    if (length > room)
      problems.push(`${file}: ${length.toFixed(2)} s, room for ${room.toFixed(2)} s`);
    console.log(
      `${status.padEnd(8)} ${file.padEnd(16)} ${length.toFixed(2)} s of ${room.toFixed(2)} s`,
    );
  });
}

writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`\nWrote ${Object.keys(manifest).length} lines to ${outDir}`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  console.error("Shorten the line, raise --rate, or move its `at` in src/timeline.json.");
  process.exit(1);
}
