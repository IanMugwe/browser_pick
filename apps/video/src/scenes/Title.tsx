import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Logo } from "../components/Logo";
import { Scene } from "../components/Scene";
import { brand } from "../theme";

/** Scene 3: the icon draws on, then the name and the promise. */
export function Title() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const portrait = height > width;
  const size = portrait ? 360 : 300;
  const name = spring({ frame: frame - 30, fps, config: { damping: 18 } });
  const line = interpolate(frame, [55, 75], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <Scene>
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 40,
        }}
      >
        <Logo
          size={size}
          progress={interpolate(frame, [0, 40], [0, 1], { extrapolateRight: "clamp" })}
        />
        <div
          style={{
            fontSize: portrait ? 120 : 110,
            fontWeight: 800,
            letterSpacing: -3,
            color: brand.text,
            opacity: name,
            transform: `translateY(${(1 - name) * 30}px)`,
          }}
        >
          Browser Pick
        </div>
        <div
          style={{
            fontSize: portrait ? 50 : 44,
            color: brand.muted,
            opacity: line,
            textAlign: "center",
            maxWidth: width * 0.85,
          }}
        >
          Every link, in the right browser and the right profile.
        </div>
      </div>
    </Scene>
  );
}
