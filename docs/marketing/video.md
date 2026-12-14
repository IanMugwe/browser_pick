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
| 1 Problem            | 0–300            | Screen recording `problem`                  |
| 2 Workaround         | 300–540          | Screen recording `workaround`               |
| 3 Title              | 540–720          | Animated logo and name                      |
| 4 Picker demo        | 720–1260         | Real components: type "work", Enter, opened |
| 5 CLI sign-in        | 1260–1560        | Screen recording `cliLogin`                 |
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

## Adding the screen recordings

Scenes 1, 2 and 5 need real recordings. Until they exist, those scenes show
a striped **RECORDING NEEDED** slate describing what to record, so a missing
clip can't go unnoticed.

1. Record with demo Chrome profiles (see the checklist in
   `launch-video-script.md`): ⇧⌘5 › Record Selected Portion.
2. Trim each clip to its scene length (10 s, 8 s, 10 s), then save it as an
   MP4 or MOV in `apps/video/public/`, for example `problem.mp4`.
3. Set its file name in `apps/video/src/Root.tsx`:

   ```ts
   const recordings = { problem: "problem.mp4", workaround: null, cliLogin: null };
   ```

The vertical cut crops the same recordings to fill the frame. Record with
the important part near the centre.

## Voiceover and music

Not included yet. Add a voiceover or a licensed music track to
`apps/video/public/` and play it with Remotion's `<Audio src={staticFile(…)} />`
in `Launch.tsx`. Time the scenes to the voiceover: the scene lengths are in
`LAUNCH_SCENES` (`Launch.tsx`) and the picker's timings in `PICKER`
(`scenes/PickerDemo.tsx`).

## Fonts

The video uses the macOS system font (San Francisco), so render it on a
Mac. Rendered elsewhere, the text falls back to another sans-serif font.

## Remotion's license

Browser Pick is MIT licensed, but Remotion has its own license: free for
individuals and small companies, with a paid company license above a
certain size. Check the current terms at
[remotion.dev/license](https://www.remotion.dev/license) before
publishing.
