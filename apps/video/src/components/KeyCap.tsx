import { spring, useCurrentFrame, useVideoConfig } from "remotion";

/** A keyboard shortcut badge, e.g. ⌘C, that pops in at `at`. */
export function KeyCap({ keys, at, x, y }: { keys: string; at: number; x: number; y: number }) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const s = spring({ frame: frame - at, fps, config: { damping: 12 } });
  if (frame < at) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: width * x,
        top: height * y,
        padding: "14px 26px",
        borderRadius: 14,
        background: "#f5f5f7",
        color: "#1d1d1f",
        fontSize: 48,
        fontWeight: 700,
        boxShadow: "0 6px 0 #b0b0b5, 0 20px 40px rgb(0 0 0 / 0.4)",
        transform: `scale(${s})`,
      }}
    >
      {keys}
    </div>
  );
}
