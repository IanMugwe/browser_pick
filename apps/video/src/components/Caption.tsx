import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { brand } from "../theme";

/**
 * A caption shown from `from` to `to` (frames, relative to the scene).
 * Burned into the video, because many people watch muted.
 */
export function Caption({
  text,
  from = 0,
  to,
  position = "bottom",
}: {
  text: string;
  from?: number;
  to?: number;
  position?: "top" | "bottom";
}) {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const end = to ?? durationInFrames;
  if (frame < from || frame > end) return null;
  const opacity = interpolate(frame, [from, from + 8, end - 8, end], [0, 1, 1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const lift = interpolate(frame, [from, from + 10], [12, 0], { extrapolateRight: "clamp" });
  const portrait = height > width;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        [position]: portrait ? height * 0.1 : height * 0.07,
        display: "flex",
        justifyContent: "center",
        opacity,
        transform: `translateY(${lift}px)`,
      }}
    >
      <span
        style={{
          maxWidth: width * 0.86,
          padding: "14px 28px",
          borderRadius: 18,
          background: "rgb(0 0 0 / 0.55)",
          color: brand.text,
          fontSize: portrait ? 58 : 46,
          fontWeight: 650,
          letterSpacing: -0.5,
          textAlign: "center",
          lineHeight: 1.2,
        }}
      >
        {text}
      </span>
    </div>
  );
}
