import { Caption } from "../components/Caption";
import { Recording } from "../components/Recording";
import { Scene } from "../components/Scene";

/** A scene built around a screen recording, with a caption. */
export function RecordingScene({
  file,
  needed,
  caption,
}: {
  file: string | null;
  needed: string;
  caption: string;
}) {
  return (
    <Scene>
      <Recording file={file} needed={needed} />
      <Caption text={caption} from={6} />
    </Scene>
  );
}
