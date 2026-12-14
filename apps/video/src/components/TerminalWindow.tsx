import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { typed } from "../scenes/timing";

export interface TerminalLine {
  /** Frame (relative to the scene) at which the line starts. */
  at: number;
  text: string;
  /** A command: typed character by character after a "$ " prompt. */
  command?: boolean;
  color?: string;
}

const MONO = '"SF Mono", Menlo, Monaco, monospace';

/**
 * A macOS Terminal-style window that types commands and prints output on
 * cue. Everything shown is demo text; no real shell is involved.
 */
export function TerminalWindow({
  lines,
  enterAt = 0,
  title = "Terminal",
  widthRatio = 0.62,
  top = 0.2,
}: {
  lines: TerminalLine[];
  enterAt?: number;
  title?: string;
  widthRatio?: number;
  top?: number;
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const portrait = height > width;
  const w = Math.min(width * (portrait ? 0.9 : widthRatio), 1300);
  const s = spring({ frame: frame - enterAt, fps, config: { damping: 18 } });
  const fontSize = portrait ? 34 : 30;
  const visible = lines.filter((l) => frame >= l.at);
  const last = visible[visible.length - 1];
  const cursorOn = Math.floor(frame / 15) % 2 === 0;

  return (
    <div
      style={{
        position: "absolute",
        left: (width - w) / 2,
        top: height * top,
        width: w,
        borderRadius: 14,
        overflow: "hidden",
        background: "#1c1c1e",
        boxShadow: "0 30px 80px rgb(0 0 0 / 0.5), 0 0 0 1px rgb(255 255 255 / 0.1)",
        opacity: s,
        transform: `translateY(${(1 - s) * 30}px)`,
      }}
    >
      <div
        style={{
          height: 44,
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "0 18px",
          background: "#2c2c2e",
        }}
      >
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <span key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />
        ))}
        <span
          style={{ flex: 1, textAlign: "center", color: "#a1a1a6", fontSize: 20, marginRight: 70 }}
        >
          {title}
        </span>
      </div>
      <div
        style={{
          padding: "24px 28px",
          minHeight: portrait ? 520 : 380,
          fontFamily: MONO,
          fontSize,
          lineHeight: 1.5,
          color: "#f5f5f7",
          whiteSpace: "pre-wrap",
          wordBreak: "break-all",
        }}
      >
        {visible.map((line, i) => (
          <div key={i} style={{ color: line.color }}>
            {line.command ? (
              <>
                <span style={{ color: "#30d158" }}>$ </span>
                {typed(line.text, frame, line.at, 2)}
                {line === last && cursorOn ? "▍" : ""}
              </>
            ) : (
              line.text
            )}
          </div>
        ))}
        {(!last || !last.command) && (
          <div>
            <span style={{ color: "#30d158" }}>$ </span>
            {cursorOn ? "▍" : ""}
          </div>
        )}
      </div>
    </div>
  );
}
