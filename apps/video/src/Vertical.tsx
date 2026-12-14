import { Sequence } from "remotion";
import type { VideoProps } from "./Launch";
import { CallToAction } from "./scenes/CallToAction";
import { PickerDemo } from "./scenes/PickerDemo";
import { Problem } from "./scenes/Problem";
import { RecordingScene } from "./scenes/RecordingScene";
import { Workaround } from "./scenes/Workaround";

export const VERTICAL_FRAMES = 600;

/** The 20-second vertical cut (1080 × 1920) for Shorts, Reels and TikTok. */
export function Vertical({ recordings }: VideoProps) {
  return (
    <>
      <Sequence name="problem" from={0} durationInFrames={90}>
        <Sequence from={-45} durationInFrames={135}>
          {recordings.problem ? (
            <RecordingScene file={recordings.problem} caption="POV: wrong account again" />
          ) : (
            <Problem caption="POV: wrong account again" />
          )}
        </Sequence>
      </Sequence>
      <Sequence name="workaround" from={90} durationInFrames={90}>
        <Sequence from={-40} durationInFrames={130}>
          {recordings.workaround ? (
            <RecordingScene file={recordings.workaround} caption="every. single. time." />
          ) : (
            <Workaround caption="every. single. time." />
          )}
        </Sequence>
      </Sequence>
      {/* The picker demo, starting just before the window appears. */}
      <Sequence name="picker" from={180} durationInFrames={270}>
        <Sequence from={-12} durationInFrames={282}>
          <PickerDemo compact />
        </Sequence>
      </Sequence>
      <Sequence name="cta" from={450} durationInFrames={150}>
        <CallToAction />
      </Sequence>
    </>
  );
}
