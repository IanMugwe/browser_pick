import { Composition, staticFile } from "remotion";
import { Launch, LAUNCH_FRAMES, type VideoProps, type Voiceover } from "./Launch";
import timeline from "./timeline.json";
import { Vertical, VERTICAL_FRAMES } from "./Vertical";

/**
 * Optional real screen recordings, by file name in apps/video/public/.
 * Null means the animated version of that scene is used.
 */
const recordings: VideoProps["recordings"] = {
  problem: null,
  workaround: null,
  cliLogin: null,
};

export function Root() {
  return (
    <>
      <Composition
        id="Launch"
        component={Launch}
        durationInFrames={LAUNCH_FRAMES}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{ recordings, voiceover: null }}
        calculateMetadata={async ({ props }) => ({
          props: { ...props, voiceover: await loadVoiceover() },
        })}
      />
      <Composition
        id="Vertical"
        component={Vertical}
        durationInFrames={VERTICAL_FRAMES}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ recordings }}
      />
    </>
  );
}

/**
 * Reads public/voiceover/manifest.json, written by `pnpm voiceover`. Without
 * it the video renders silently.
 */
async function loadVoiceover(): Promise<Voiceover> {
  try {
    const res = await fetch(staticFile(`${timeline.voiceoverFolder}/manifest.json`));
    return res.ok ? ((await res.json()) as Voiceover) : null;
  } catch {
    return null;
  }
}
