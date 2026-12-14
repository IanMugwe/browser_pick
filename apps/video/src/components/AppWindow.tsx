import type { ReactNode } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import "../../../desktop/src/styles/global.css";
import { appDarkMode } from "../theme";

export const WINDOW_WIDTH = 480;
export const WINDOW_HEIGHT = 640;

/**
 * A macOS-style window at the app's real size (480 × 640), scaled up to fit
 * the video, rendering its children with the app's dark-mode styles.
 * It springs in at `enterAt` and out at `exitAt`.
 */
export function AppWindow({
  children,
  enterAt = 0,
  exitAt,
  title = "Browser Pick",
  scale: scaleOverride,
  height: contentHeight = WINDOW_HEIGHT,
}: {
  children: ReactNode;
  enterAt?: number;
  exitAt?: number;
  title?: string;
  scale?: number;
  /** Content height; defaults to the app's real 640 px. */
  height?: number;
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const fit = Math.min((width * 0.8) / WINDOW_WIDTH, (height * 0.68) / WINDOW_HEIGHT);
  const base = scaleOverride ?? fit;
  const appear = spring({ frame: frame - enterAt, fps, config: { damping: 16, mass: 0.7 } });
  const leave =
    exitAt === undefined ? 0 : spring({ frame: frame - exitAt, fps, config: { damping: 20 } });
  const visible = appear * (1 - leave);
  if (visible <= 0.001) return null;

  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "46%",
        width: WINDOW_WIDTH,
        height: contentHeight + 28,
        marginLeft: -WINDOW_WIDTH / 2,
        marginTop: -(contentHeight + 28) / 2,
        transform: `scale(${base * (0.9 + 0.1 * visible)})`,
        opacity: visible,
        borderRadius: 12,
        overflow: "hidden",
        boxShadow: "0 30px 80px rgb(0 0 0 / 0.55), 0 0 0 1px rgb(255 255 255 / 0.1)",
        ...appDarkMode,
      }}
    >
      <div
        style={{
          height: 28,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 12px",
          background: "#2c2c2e",
          borderBottom: "1px solid rgb(0 0 0 / 0.4)",
        }}
      >
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <span key={c} style={{ width: 12, height: 12, borderRadius: 6, background: c }} />
        ))}
        <span
          style={{ flex: 1, textAlign: "center", fontSize: 13, color: "#a1a1a6", marginRight: 52 }}
        >
          {title}
        </span>
      </div>
      <div style={{ height: contentHeight, position: "relative" }}>{children}</div>
    </div>
  );
}
