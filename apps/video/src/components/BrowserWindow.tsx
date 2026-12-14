import type { ReactNode } from "react";
import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { brand } from "../theme";

/**
 * A generic browser window (no real browser's branding) with an address bar
 * and a profile badge, for the "before Browser Pick" scenes.
 */
export function BrowserWindow({
  url,
  profile,
  profileColor = brand.orange,
  enterAt = 0,
  left = 0.5,
  top = 0.18,
  widthRatio = 0.6,
  highlightUrl = false,
  children,
}: {
  url: string;
  profile: string;
  profileColor?: string;
  enterAt?: number;
  /** Horizontal centre, as a fraction of the video width. */
  left?: number;
  top?: number;
  widthRatio?: number;
  highlightUrl?: boolean;
  children: ReactNode;
}) {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const portrait = height > width;
  const w = Math.min(width * (portrait ? 0.9 : widthRatio), 1250);
  const s = spring({ frame: frame - enterAt, fps, config: { damping: 15 } });
  if (frame < enterAt) return null;
  const fontSize = portrait ? 30 : 24;
  return (
    <div
      style={{
        position: "absolute",
        left: width * (portrait ? 0.5 : left) - w / 2,
        top: height * top,
        width: w,
        borderRadius: 14,
        overflow: "hidden",
        background: "#ffffff",
        boxShadow: "0 30px 80px rgb(0 0 0 / 0.5)",
        opacity: s,
        transform: `scale(${0.92 + 0.08 * s})`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 14,
          padding: "14px 18px",
          background: "#e8eaed",
          fontSize,
          color: "#3c4043",
        }}
      >
        {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
          <span key={c} style={{ width: 14, height: 14, borderRadius: 7, background: c }} />
        ))}
        <span
          style={{
            flex: 1,
            marginLeft: 8,
            padding: "8px 18px",
            borderRadius: 20,
            background: "#fff",
            overflow: "hidden",
            whiteSpace: "nowrap",
            textOverflow: "ellipsis",
          }}
        >
          <span style={{ background: highlightUrl ? "#a8c7fa" : undefined }}>{url}</span>
        </span>
        <span
          style={{
            padding: "6px 16px",
            borderRadius: 18,
            background: profileColor,
            color: "#fff",
            fontWeight: 650,
          }}
        >
          {profile}
        </span>
      </div>
      <div style={{ padding: portrait ? "50px 40px" : "40px 48px", color: "#1f2328" }}>
        {children}
      </div>
    </div>
  );
}

/** A signed-out sign-in page, as a stand-in for any service's login. */
export function SignInPage({ typedPassword = 0 }: { typedPassword?: number }) {
  const { width, height } = useVideoConfig();
  const portrait = height > width;
  const field = {
    border: "1px solid #d0d7de",
    borderRadius: 8,
    padding: "12px 16px",
    fontSize: portrait ? 30 : 24,
    background: "#f6f8fa",
    minHeight: portrait ? 58 : 50,
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18 }}>
      <div style={{ fontSize: portrait ? 44 : 36, fontWeight: 600 }}>Sign in to continue</div>
      <div style={{ width: "70%", display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={field}>you@example.com</div>
        <div style={field}>{"•".repeat(typedPassword)}</div>
        <div
          style={{
            ...field,
            background: "#1f883d",
            color: "#fff",
            textAlign: "center",
            fontWeight: 600,
            border: "none",
          }}
        >
          Sign in
        </div>
      </div>
    </div>
  );
}
