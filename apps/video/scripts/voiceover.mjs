#!/usr/bin/env node
// Generates the launch video's voiceover from src/timeline.json.
//
//   pnpm voiceover                           Kokoro (open model, Apache-2.0)
//   pnpm voiceover --voice am_michael --speed 1.05
//   pnpm voiceover --engine say              macOS `say` (draft only, see docs)
//   pnpm voiceover --manifest-only           use your own recordings
//
// Writes public/voiceover/<scene>-<n>.wav and public/voiceover/manifest.json
// (file -> length in seconds), and checks that every line ends before the
// next one starts and inside its scene. Commands run without a shell.
//
// Kokoro runs on this computer. The first run downloads the model
// (onnx-community/Kokoro-82M-v1.0-ONNX, Apache-2.0) from Hugging Face and
// caches it; the script text is never sent anywhere.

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
const manifestOnly = args.includes("--manifest-only");
const engine = manifestOnly ? "none" : option("--engine", "kokoro");

const KOKORO_MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";

/** Returns an async function (text, path) that writes one line as a WAV file. */
async function makeSpeaker() {
  if (engine === "kokoro") {
    const voice = option("--voice", "af_heart");
    const speed = Number(option("--speed", "1"));
    const { KokoroTTS } = await import("kokoro-js");
    console.log(`Kokoro, voice ${voice}, speed ${speed} (first run downloads the model)\n`);
    const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL, { dtype: "fp32", device: "cpu" });
    const speak = async (text, path) => {
      const audio = await tts.generate(text, { voice, speed });
      writeFileSync(path, pcm16Wav(audio.audio, audio.sampling_rate));
    };
    // Release onnxruntime before exiting: process.exit() with its threads
    // alive crashes Node on macOS ("mutex lock failed").
    speak.close = () => tts.model.dispose();
    return speak;
  }
  if (engine === "say") {
    if (process.platform !== "darwin") {
      console.error("--engine say needs macOS. Use Kokoro or --manifest-only.");
      process.exit(1);
    }
    const voice = option("--voice", "Samantha");
    const rate = option("--rate", "180");
    return async (text, path) => {
      const aiff = path.replace(/\.wav$/, ".aiff");
      execFileSync("say", ["-v", voice, "-r", rate, "-o", aiff, text]);
      execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@48000", aiff, path]);
      rmSync(aiff);
    };
  }
  if (engine === "none") return null;
  console.error(`Unknown engine "${engine}". Use kokoro or say.`);
  process.exit(1);
}

/** Float samples (-1..1) to a 16-bit mono PCM WAV file. */
function pcm16Wav(samples, rate) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) =>
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s)) * 32767), i * 2),
  );
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16); // fmt chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28); // bytes per second
  header.writeUInt16LE(2, 32); // bytes per frame
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Length of a WAV file in seconds, read from its header (any WAV format). */
function seconds(path) {
  const wav = readFileSync(path);
  if (wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE")
    throw new Error(`${path} is not a WAV file`);
  let bytesPerSecond = 0;
  for (let at = 12; at + 8 <= wav.length;) {
    const id = wav.toString("ascii", at, at + 4);
    const size = wav.readUInt32LE(at + 4);
    if (id === "fmt ") bytesPerSecond = wav.readUInt32LE(at + 16);
    if (id === "data" && bytesPerSecond)
      return Math.min(size, wav.length - at - 8) / bytesPerSecond;
    at += 8 + size + (size % 2);
  }
  throw new Error(`Couldn't read the length of ${path}`);
}

mkdirSync(outDir, { recursive: true });
const speak = await makeSpeaker();
const manifest = {};
const problems = [];

for (const { scene, frames, voiceover } of timeline.launch) {
  for (const [i, cue] of voiceover.entries()) {
    const file = `${scene}-${i + 1}.wav`;
    const path = join(outDir, file);
    if (speak) await speak(cue.text, path);
    if (!existsSync(path)) {
      problems.push(`${file}: missing`);
      continue;
    }
    const length = seconds(path);
    manifest[file] = Math.round(length * 100) / 100;
    const nextAt = voiceover[i + 1]?.at ?? frames;
    const room = (nextAt - cue.at) / timeline.fps;
    if (length > room)
      problems.push(`${file}: ${length.toFixed(2)} s, room for ${room.toFixed(2)} s`);
    console.log(
      `${(length <= room ? "ok" : "TOO LONG").padEnd(8)} ${file.padEnd(16)} ${length.toFixed(2)} s of ${room.toFixed(2)} s`,
    );
  }
}

await speak?.close?.();
writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`\nWrote ${Object.keys(manifest).length} lines to ${outDir}`);
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n  ${problems.join("\n  ")}`);
  console.error("Shorten the line, raise the speed, or move its `at` in src/timeline.json.");
  process.exit(1);
}
