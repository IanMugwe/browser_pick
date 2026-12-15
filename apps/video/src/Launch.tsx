import { Html5Audio, Sequence, staticFile } from "remotion";
import timeline from "./timeline.json";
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

/**
 * Voiceover lines that exist, from public/voiceover/manifest.json: file name
 * to length in seconds. Null when no voiceover has been generated.
 */
export type Voiceover = Record<string, number> | null;

export type VideoProps = {
  recordings: Recordings;
  voiceover?: Voiceover;
};

type SceneName =
  "problem" | "workaround" | "title" | "picker" | "cliLogin" | "remember" | "privacy" | "cta";

/**
 * Scene order, lengths (frames at 30 fps) and voiceover lines, from
 * src/timeline.json (shared with scripts/voiceover.mjs).
 */
export const LAUNCH_SCENES = timeline.launch as {
  scene: SceneName;
  frames: number;
  voiceover: { at: number; text: string }[];
}[];

export const LAUNCH_FRAMES = LAUNCH_SCENES.reduce((sum, s) => sum + s.frames, 0);

/** The main video: 1920 × 1080, about 75 seconds. */
export function Launch({ recordings, voiceover = null }: VideoProps) {
  const scenes: Record<SceneName, React.ReactNode> = {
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
      {LAUNCH_SCENES.map(({ scene, frames, voiceover: lines }) => {
        const start = from;
        from += frames;
        return (
          <Sequence key={scene} name={scene} from={start} durationInFrames={frames}>
            {scenes[scene]}
            {lines.map((line, i) => {
              const file = `${scene}-${i + 1}.wav`;
              if (!voiceover || !(file in voiceover)) return null;
              return (
                <Sequence key={file} name={`voice: ${file}`} from={line.at}>
                  <Html5Audio src={staticFile(`${timeline.voiceoverFolder}/${file}`)} />
                </Sequence>
              );
            })}
          </Sequence>
        );
      })}
    </>
  );
}
