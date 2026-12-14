import { Composition } from "remotion";
import { Launch, LAUNCH_FRAMES, type VideoProps } from "./Launch";
import { Vertical, VERTICAL_FRAMES } from "./Vertical";

/**
 * Screen recordings, by file name in apps/video/public/. Leave a value null
 * until it is recorded: that scene then shows a "recording needed" slate.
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
        defaultProps={{ recordings }}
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
