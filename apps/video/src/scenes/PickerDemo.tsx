import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AppWindow } from "../components/AppWindow";
import { Caption } from "../components/Caption";
import { Picker } from "../components/Picker";
import { Scene } from "../components/Scene";
import { chrome, demoBrowsers, demoUrl } from "../data";
import { brand } from "../theme";
import { typed } from "./timing";

/** Frames (30 fps) of the picker demo, so captions and actions stay in step. */
export const PICKER = {
  linkClick: 12,
  windowIn: 24,
  typeStart: 150,
  press: 300,
  windowOut: 330,
  opened: 345,
  length: 540,
} as const;

const QUERY = "work";
const WORK = chrome.profiles.find((p) => p.displayName === "Work")!;
const PERSONAL = chrome.profiles[0]!;

/**
 * Scene 4: a link arrives, the picker opens, "work" is typed into
 * Find a profile, Enter opens the link in Chrome's Work profile.
 * `compact` shortens it for the vertical cut.
 */
export function PickerDemo({ compact = false }: { compact?: boolean }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const query = typed(QUERY, frame, PICKER.typeStart, 10);
  const profileId = query.length > 0 ? WORK.id : PERSONAL.id;
  const pressing = frame >= PICKER.press && frame < PICKER.press + 8;
  const opening = frame >= PICKER.press;

  return (
    <Scene>
      <LinkChip />
      <AppWindow enterAt={PICKER.windowIn} exitAt={PICKER.windowOut}>
        <Picker
          url={demoUrl}
          browsers={demoBrowsers}
          browserId="chrome"
          profileId={profileId}
          query={query}
          pressing={pressing}
          opening={opening}
        />
      </AppWindow>
      <Opened at={PICKER.opened} fps={fps} />
      {compact ? (
        <>
          <Caption text="Pick a browser and profile" from={PICKER.windowIn} to={PICKER.press} />
          <Caption text="Opened in the right place" from={PICKER.opened + 10} />
        </>
      ) : (
        <>
          <Caption text="Any link, from any app" from={0} to={110} />
          <Caption text="Pick a browser" from={110} to={PICKER.typeStart} />
          <Caption
            text="Find the profile and press Enter"
            from={PICKER.typeStart}
            to={PICKER.windowOut}
          />
          <Caption text="Done. Exactly where you meant." from={PICKER.opened + 10} />
        </>
      )}
    </Scene>
  );
}

/** The clicked link, as it would appear in an editor or chat. */
function LinkChip() {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const out = interpolate(frame, [PICKER.windowIn - 4, PICKER.windowIn + 6], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const click = frame >= PICKER.linkClick && frame < PICKER.linkClick + 6;
  if (out <= 0) return null;
  return (
    <div
      style={{
        position: "absolute",
        top: height * 0.42,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        opacity: out,
      }}
    >
      <span
        style={{
          fontFamily: "SF Mono, Menlo, monospace",
          fontSize: Math.min(width, height) * 0.035,
          color: brand.blue,
          textDecoration: "underline",
          padding: "16px 28px",
          borderRadius: 14,
          background: "rgb(255 255 255 / 0.06)",
          transform: click ? "scale(0.96)" : undefined,
        }}
      >
        https://github.com/login/oauth/authorize?…
      </span>
    </div>
  );
}

/** The browser window that opens in the chosen profile. */
function Opened({ at, fps }: { at: number; fps: number }) {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const s = spring({ frame: frame - at, fps, config: { damping: 15 } });
  if (frame < at) return null;
  const w = Math.min(width * 0.7, 1100);
  return (
    <div
      style={{
        position: "absolute",
        left: (width - w) / 2,
        top: height * 0.28,
        width: w,
        borderRadius: 14,
        overflow: "hidden",
        background: "#f5f5f7",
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
          background: "#dfe1e5",
          fontSize: 24,
          color: "#3c4043",
        }}
      >
        <span style={{ flex: 1, padding: "8px 16px", background: "#fff", borderRadius: 18 }}>
          github.com/login/oauth/authorize
        </span>
        <span
          style={{
            padding: "6px 14px",
            borderRadius: 16,
            background: brand.blue,
            color: "#fff",
            fontWeight: 600,
          }}
        >
          Work
        </span>
      </div>
      <div style={{ padding: "48px 40px", fontSize: 34, color: "#1d1d1f", textAlign: "center" }}>
        Google Chrome · <b>Work</b> profile
      </div>
    </div>
  );
}
