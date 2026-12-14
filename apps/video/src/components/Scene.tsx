import type { ReactNode } from "react";
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { font } from "../theme";
import { Background } from "./Background";

/** A scene with the brand background that fades in and out. */
export function Scene({ children, fade = 10 }: { children: ReactNode; fade?: number }) {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = interpolate(
    frame,
    [0, fade, durationInFrames - fade, durationInFrames],
    [0, 1, 1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );
  return (
    <AbsoluteFill style={{ opacity, fontFamily: font }}>
      <Background />
      {children}
    </AbsoluteFill>
  );
}
