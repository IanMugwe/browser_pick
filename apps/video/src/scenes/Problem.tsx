import { interpolate, useCurrentFrame } from "remotion";
import { BrowserWindow, SignInPage } from "../components/BrowserWindow";
import { Caption } from "../components/Caption";
import { Scene } from "../components/Scene";
import { TerminalWindow } from "../components/TerminalWindow";

/**
 * Scene 1: a link from the terminal opens in the default browser, in the
 * wrong profile, signed out.
 */
export function Problem({
  caption = "Wrong browser. Wrong profile. Again.",
}: {
  caption?: string;
}) {
  const frame = useCurrentFrame();
  const shake = frame > 150 && frame < 170 ? Math.sin(frame * 2.2) * 10 : 0;
  const dim = interpolate(frame, [80, 100], [1, 0.45], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <Scene>
      <div style={{ opacity: dim }}>
        <TerminalWindow
          top={0.16}
          widthRatio={0.55}
          lines={[{ at: 15, text: "open https://github.com/login", command: true }]}
        />
      </div>
      <div style={{ transform: `translateX(${shake}px)` }}>
        <BrowserWindow
          url="github.com/login"
          profile="Personal"
          enterAt={80}
          top={0.24}
          left={0.56}
        >
          <SignInPage />
        </BrowserWindow>
      </div>
      <Caption text={caption} from={110} />
    </Scene>
  );
}
