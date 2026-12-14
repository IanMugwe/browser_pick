import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Logo } from "../components/Logo";
import { Scene } from "../components/Scene";
import { repoUrl } from "../data";
import { brand } from "../theme";
import { typed } from "./timing";

const COMMAND = "./scripts/install.sh";

/** Scene 8: install in one command; the GitHub address stays on screen. */
export function CallToAction() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const portrait = height > width;
  const url = spring({ frame: frame - 60, fps, config: { damping: 16 } });
  const cursor = Math.floor(frame / 15) % 2 === 0 ? "▍" : " ";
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
          gap: 48,
        }}
      >
        <Logo size={portrait ? 220 : 170} />
        <div
          style={{
            width: portrait ? width * 0.86 : 980,
            padding: "28px 36px",
            borderRadius: 18,
            background: "#111214",
            border: "1px solid rgb(255 255 255 / 0.1)",
            fontFamily: "SF Mono, Menlo, monospace",
            fontSize: portrait ? 44 : 40,
            color: brand.text,
          }}
        >
          <span style={{ color: "#30d158" }}>$ </span>
          {typed(COMMAND, frame, 10, 2)}
          {cursor}
        </div>
        <div
          style={{ textAlign: "center", opacity: url, transform: `scale(${0.95 + 0.05 * url})` }}
        >
          <div style={{ fontSize: portrait ? 50 : 44, color: brand.muted }}>
            Free and open source for macOS
          </div>
          <div
            style={{
              marginTop: 14,
              fontSize: portrait ? 56 : 58,
              fontWeight: 800,
              color: brand.text,
            }}
          >
            {repoUrl}
          </div>
        </div>
      </div>
    </Scene>
  );
}
