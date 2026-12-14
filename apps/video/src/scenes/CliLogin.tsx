import { useCurrentFrame } from "remotion";
import { AppWindow } from "../components/AppWindow";
import { Caption } from "../components/Caption";
import { Picker } from "../components/Picker";
import { Scene } from "../components/Scene";
import { TerminalWindow } from "../components/TerminalWindow";
import { chrome, demoBrowsers } from "../data";
import { typed } from "./timing";

const WORK = chrome.profiles.find((p) => p.displayName === "Work")!;
const PERSONAL = chrome.profiles[0]!;

/**
 * Scene 5: a command-line login opens its sign-in page; Browser Pick asks
 * where; the login completes. Demo output only (a typical `gh` login).
 */
export function CliLogin() {
  const frame = useCurrentFrame();
  const query = typed("work", frame, 120, 8);
  return (
    <Scene>
      <TerminalWindow
        top={0.14}
        lines={[
          { at: 10, text: "gh auth login --web", command: true },
          { at: 55, text: "! First copy your one-time code: 4F2C-9B7E", color: "#ffd60a" },
          { at: 65, text: "Press Enter to open github.com in your browser..." },
          { at: 215, text: "✓ Authentication complete.", color: "#30d158" },
          { at: 225, text: "✓ Logged in as demo-user", color: "#30d158" },
        ]}
      />
      <AppWindow enterAt={80} exitAt={195} scale={1.05}>
        <Picker
          url="https://github.com/login/device"
          browsers={demoBrowsers}
          browserId="chrome"
          profileId={query.length > 0 ? WORK.id : PERSONAL.id}
          query={query}
          pressing={frame >= 175 && frame < 182}
          opening={frame >= 175}
        />
      </AppWindow>
      <Caption text="OAuth and CLI logins land in the right account" from={20} />
    </Scene>
  );
}
