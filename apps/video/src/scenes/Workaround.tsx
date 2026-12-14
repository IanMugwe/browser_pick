import { useCurrentFrame } from "remotion";
import { BrowserWindow, SignInPage } from "../components/BrowserWindow";
import { Caption } from "../components/Caption";
import { KeyCap } from "../components/KeyCap";
import { Scene } from "../components/Scene";
import { brand } from "../theme";

/** Scene 2: copy the link, switch browser and profile, paste, sign in again. */
export function Workaround({
  caption = "Copy. Switch. Paste. Log in again.",
}: {
  caption?: string;
}) {
  const frame = useCurrentFrame();
  const password = Math.max(0, Math.min(10, Math.floor((frame - 130) / 4)));
  return (
    <Scene>
      <BrowserWindow
        url="github.com/login"
        profile="Personal"
        enterAt={0}
        left={0.4}
        top={0.12}
        widthRatio={0.5}
        highlightUrl={frame >= 15 && frame < 70}
      >
        <SignInPage />
      </BrowserWindow>
      <KeyCap keys="⌘L  ⌘C" at={18} x={0.62} y={0.12} />
      <BrowserWindow
        url={frame >= 95 ? "github.com/login" : ""}
        profile="Work"
        profileColor={brand.blue}
        enterAt={60}
        left={0.6}
        top={0.3}
        widthRatio={0.5}
      >
        <SignInPage typedPassword={password} />
      </BrowserWindow>
      <KeyCap keys="⌘V  ↩" at={92} x={0.08} y={0.42} />
      <Caption text={caption} from={10} />
    </Scene>
  );
}
