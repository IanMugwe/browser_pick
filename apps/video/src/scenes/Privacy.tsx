import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Scene } from "../components/Scene";
import { brand } from "../theme";

const POINTS = [
  "Never reads passwords or cookies",
  "Never logs your links",
  "No network requests",
  "Open source · MIT",
];

/** Scene 7: private by design. */
export function Privacy() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const portrait = height > width;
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
          gap: 28,
        }}
      >
        <div
          style={{
            fontSize: portrait ? 72 : 64,
            fontWeight: 800,
            color: brand.text,
            marginBottom: 20,
          }}
        >
          Private by design
        </div>
        {POINTS.map((point, i) => {
          const s = spring({ frame: frame - 15 - i * 12, fps, config: { damping: 16 } });
          return (
            <div
              key={point}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 22,
                width: portrait ? width * 0.85 : 900,
                padding: "22px 32px",
                borderRadius: 18,
                background: "rgb(255 255 255 / 0.07)",
                color: brand.text,
                fontSize: portrait ? 46 : 40,
                opacity: s,
                transform: `translateY(${(1 - s) * 24}px)`,
              }}
            >
              <span style={{ color: "#30d158", fontWeight: 800 }}>✓</span>
              {point}
            </div>
          );
        })}
      </div>
    </Scene>
  );
}
