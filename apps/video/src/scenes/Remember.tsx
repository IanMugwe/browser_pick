import { spring, useCurrentFrame, useVideoConfig } from "remotion";
import { AppWindow } from "../components/AppWindow";
import { Caption } from "../components/Caption";
import { Picker } from "../components/Picker";
import { Scene } from "../components/Scene";
import routerStyles from "../../../desktop/src/pages/Router/RouterPage.module.css";
import { chrome, demoBrowsers, demoUrl } from "../data";
import { brand } from "../theme";

const WORK = chrome.profiles.find((p) => p.displayName === "Work")!;
const LINKS = ["linear.app/acme/issue/42", "console.cloud.google.com", "vercel.com/acme"];

/**
 * Scene 6: tick Remember my choice, then later links open straight away;
 * the status screen offers Ask Every Time.
 */
export function Remember() {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  return (
    <Scene>
      <AppWindow enterAt={0} exitAt={70}>
        <Picker
          url={demoUrl}
          browsers={demoBrowsers}
          browserId="chrome"
          profileId={WORK.id}
          remember={frame >= 30}
          pressing={frame >= 55 && frame < 62}
          opening={frame >= 55}
        />
      </AppWindow>
      {LINKS.map((link, i) => {
        const at = 85 + i * 22;
        const s = spring({ frame: frame - at, fps, config: { damping: 14 } });
        if (frame < at || frame > 175) return null;
        return (
          <div
            key={link}
            style={{
              position: "absolute",
              left: width * 0.5 - 420,
              top: height * 0.3 + i * 110,
              width: 840,
              display: "flex",
              justifyContent: "space-between",
              padding: "22px 30px",
              borderRadius: 16,
              background: "rgb(255 255 255 / 0.08)",
              color: brand.text,
              fontSize: 30,
              opacity: s,
              transform: `translateX(${(1 - s) * -60}px)`,
            }}
          >
            <span>{link}</span>
            <span style={{ color: brand.blue }}>→ Chrome · Work</span>
          </div>
        );
      })}
      <AppWindow enterAt={175} title="Browser Pick" height={190} scale={2.1}>
        <div className={routerStyles.page} style={{ padding: 24 }}>
          <section className={routerStyles.notice}>
            <p className={routerStyles.strong}>
              Links open in Google Chrome (Work) without asking.
            </p>
            <p>If that browser or profile can't be used, Browser Pick asks instead.</p>
            <button type="button" className={routerStyles.button}>
              Ask Every Time
            </button>
          </section>
        </div>
      </AppWindow>
      <Caption text="Remember it…" from={20} to={80} />
      <Caption text="…and later links open straight away" from={85} to={175} />
      <Caption text="Or ask every time. Your call." from={180} />
    </Scene>
  );
}
