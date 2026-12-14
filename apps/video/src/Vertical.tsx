import { Sequence } from "remotion";
import type { VideoProps } from "./Launch";
import { CallToAction } from "./scenes/CallToAction";
import { PickerDemo } from "./scenes/PickerDemo";
import { RecordingScene } from "./scenes/RecordingScene";

export const VERTICAL_FRAMES = 600;

/** The 20-second vertical cut (1080 × 1920) for Shorts, Reels and TikTok. */
export function Vertical({ recordings }: VideoProps) {
  return (
    <>
      <Sequence name="problem" from={0} durationInFrames={90}>
        <RecordingScene
          file={recordings.problem}
          needed="Link opening in the wrong profile (vertical crop)"
          caption="POV: the link opened in the wrong account"
        />
      </Sequence>
      <Sequence name="workaround" from={90} durationInFrames={90}>
        <RecordingScene
          file={recordings.workaround}
          needed="Fast copy, switch, paste montage"
          caption="every. single. time."
        />
      </Sequence>
      {/* The picker demo, starting just before the window appears. */}
      <Sequence name="picker" from={180} durationInFrames={270}>
        <Sequence from={-12}>
          <PickerDemo compact />
        </Sequence>
      </Sequence>
      <Sequence name="cta" from={450} durationInFrames={150}>
        <CallToAction />
      </Sequence>
    </>
  );
}
