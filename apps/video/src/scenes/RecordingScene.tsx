import { Caption } from "../components/Caption";
import { Recording } from "../components/Recording";
import { Scene } from "../components/Scene";

/** A scene built around a real screen recording, with a caption. */
export function RecordingScene({ file, caption }: { file: string; caption: string }) {
  return (
    <Scene>
      <Recording file={file} />
      <Caption text={caption} from={6} />
    </Scene>
  );
}
