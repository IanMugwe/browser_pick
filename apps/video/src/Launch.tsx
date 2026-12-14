import { Sequence } from "remotion";
import { CallToAction } from "./scenes/CallToAction";
import { CliLogin } from "./scenes/CliLogin";
import { Problem } from "./scenes/Problem";
import { Workaround } from "./scenes/Workaround";
import { PickerDemo } from "./scenes/PickerDemo";
import { Privacy } from "./scenes/Privacy";
import { RecordingScene } from "./scenes/RecordingScene";
import { Remember } from "./scenes/Remember";
import { Title } from "./scenes/Title";

/**
 * Optional real screen recordings (file names in apps/video/public/). When
 * one is set, it replaces the animated version of that scene.
 */
export type Recordings = {
  /** Scene 1: a link opening in the wrong browser profile. */
  problem: string | null;
  /** Scene 2: copy, switch browser, paste, sign in again. */
  workaround: string | null;
  /** Scene 5: a CLI login choosing the right profile. */
  cliLogin: string | null;
};

export type VideoProps = {
  recordings: Recordings;
};

/** Scene lengths in frames at 30 fps (docs/marketing/launch-video-script.md). */
export const LAUNCH_SCENES = [
  ["problem", 300],
  ["workaround", 240],
  ["title", 180],
  ["picker", 540],
  ["cliLogin", 300],
  ["remember", 240],
  ["privacy", 240],
  ["cta", 210],
] as const;

export const LAUNCH_FRAMES = LAUNCH_SCENES.reduce((sum, [, n]) => sum + n, 0);

/** The main video: 1920 × 1080, about 75 seconds. */
export function Launch({ recordings }: VideoProps) {
  const scenes: Record<(typeof LAUNCH_SCENES)[number][0], React.ReactNode> = {
    problem: recordings.problem ? (
      <RecordingScene file={recordings.problem} caption="Wrong browser. Wrong profile. Again." />
    ) : (
      <Problem />
    ),
    workaround: recordings.workaround ? (
      <RecordingScene file={recordings.workaround} caption="Copy. Switch. Paste. Log in again." />
    ) : (
      <Workaround />
    ),
    title: <Title />,
    picker: <PickerDemo />,
    cliLogin: recordings.cliLogin ? (
      <RecordingScene
        file={recordings.cliLogin}
        caption="OAuth and CLI logins land in the right account"
      />
    ) : (
      <CliLogin />
    ),
    remember: <Remember />,
    privacy: <Privacy />,
    cta: <CallToAction />,
  };
  let from = 0;
  return (
    <>
      {LAUNCH_SCENES.map(([name, frames]) => {
        const start = from;
        from += frames;
        return (
          <Sequence key={name} name={name} from={start} durationInFrames={frames}>
            {scenes[name]}
          </Sequence>
        );
      })}
    </>
  );
}
