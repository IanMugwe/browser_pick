# Launch video (Remotion)

The launch video is code, in `apps/video`, built with
[Remotion](https://www.remotion.dev). It follows
[`launch-video-script.md`](launch-video-script.md).

The picker scenes use the app's **real components and styles**
(`BrowserSelector`, `ProfileSelector`, `RequestPreview`, `RememberChoice`,
the form layout), driven by the video's timeline instead of clicks. When
the app's interface changes, re-rendering updates the video. Demo browsers
and profiles live in `apps/video/src/data.ts`; never put real profile
names there.

## Compositions

| Id         | Size        | Length | Use                       |
| ---------- | ----------- | ------ | ------------------------- |
| `Launch`   | 1920 × 1080 | 75 s   | README, YouTube, LinkedIn |
| `Vertical` | 1080 × 1920 | 20 s   | Shorts, Reels, TikTok     |

| Scene (Launch)       | Frames at 30 fps | Built from                                  |
| -------------------- | ---------------- | ------------------------------------------- |
| 1 Problem            | 0–300            | Animated terminal and browser window        |
| 2 Workaround         | 300–540          | Animated copy, switch, paste, sign in again |
| 3 Title              | 540–720          | Animated logo and name                      |
| 4 Picker demo        | 720–1260         | Real components: type "work", Enter, opened |
| 5 CLI sign-in        | 1260–1560        | Animated terminal plus the real picker      |
| 6 Remember my choice | 1560–1800        | Real components, then the status panel      |
| 7 Private by design  | 1800–2040        | Animated list                               |
| 8 Install and GitHub | 2040–2250        | Typed install command, repository address   |

## Working on it

```sh
pnpm video                                   # Remotion Studio: preview and scrub
pnpm --filter @browser-pick/video render:launch
pnpm --filter @browser-pick/video render:vertical
pnpm --filter @browser-pick/video still Launch out/frame.png --frame=920
```

Renders go to `apps/video/out/`, which git ignores. Upload the MP4s to the
GitHub release, YouTube or social sites; don't commit them. The first
render downloads Remotion's headless browser. A full `Launch` render takes
about 4 minutes on an Intel Mac.

## Optional: real screen recordings

Every scene is animated, so the video renders without any recordings.
Scenes 1, 2 and 5 use an animated terminal and a generic browser window
(no real browser branding) with demo data only. The terminal output in
scene 5 imitates a typical `gh auth login --web`; it is a dramatisation,
and nothing is signed in.

To use a real recording instead:

1. Record with demo browser profiles (see the checklist in
   `launch-video-script.md`): ⇧⌘5 › Record Selected Portion. Record only
   the demo windows: no real profiles, accounts, tabs or notifications.
2. Trim it to the scene's length (10 s, 8 s or 10 s) and save it as an MP4
   or MOV in `apps/video/public/`, for example `problem.mp4`.
3. Set its file name in `apps/video/src/Root.tsx`:

   ```ts
   const recordings = { problem: "problem.mp4", workaround: null, cliLogin: null };
   ```

The vertical cut crops recordings to fill the frame. Keep the important
part near the centre.

Why these weren't recorded for you: computer use can watch the screen,
but it can't type into Terminal or control browsers, by design.

## Voiceover

The lines and their timing live in `apps/video/src/timeline.json`: for each
scene, its length in frames and the frames at which each line starts. The
video and the voiceover script both read this file.

```sh
pnpm --filter @browser-pick/video voiceover
```

This speaks every line with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M),
an open text-to-speech model, saves
`apps/video/public/voiceover/<scene>-<n>.wav` and `manifest.json`, and
checks that each line ends before the next one starts. The next render
includes the voiceover automatically. Without `manifest.json`, the video
renders silently.

Kokoro runs on your computer through `kokoro-js`. The first run downloads
the model (`onnx-community/Kokoro-82M-v1.0-ONNX`, about 300 MB) from
Hugging Face and caches it; after that it works offline. The script text is
never sent anywhere.

**Licensing.** The Kokoro model and `kokoro-js` are Apache-2.0 (checked
2026-12-16 on Hugging Face and npm), so the generated audio can be
published, including commercially.

Options:

- `--voice am_michael --speed 1.05`: another Kokoro voice and speed. The
  default is `af_heart`. Voices are listed on the model page under
  `VOICES.md`; names start with `a` (American) or `b` (British), then `f`
  or `m`.
- `--manifest-only`: use your own recordings. Record each line, save it as
  `<scene>-<n>.wav` (for example `picker-2.wav`) in
  `apps/video/public/voiceover/`, then run this to measure the files and
  check the timing.
- `--engine say [--voice Samantha --rate 180]`: the macOS voices. Draft
  only: Apple's software license limits the built-in voices to personal,
  non-commercial use.

If a line is too long, the script says so: shorten the text, speak faster,
or move its `at` in `timeline.json`. The audio files are ignored by git.

The vertical cut has no voiceover. Short-form videos usually rely on
captions and music.

## Music

Not included yet. Add a licensed track to `apps/video/public/` and play it
quietly under the voice with `<Html5Audio src={staticFile("music.mp3")} volume={0.15} />`
in `Launch.tsx`.

## Fonts

The video uses the macOS system font (San Francisco), so render it on a
Mac. Rendered elsewhere, the text falls back to another sans-serif font.

## Remotion's license

Browser Pick is MIT licensed, but Remotion has its own license: free for
individuals and small companies, with a paid company license above a
certain size. Check the current terms at
[remotion.dev/license](https://www.remotion.dev/license) before
publishing.
