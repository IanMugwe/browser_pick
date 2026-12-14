import type { Browser, BrowserProfile } from "../../desktop/src/types/browser";

/**
 * Demo browsers and profiles shown in the video. Never use real profile
 * names here: the video is public.
 */
const profile = (browserId: string, dir: string, name: string): BrowserProfile => ({
  id: `${browserId}:${dir}`,
  browserId,
  profileIdentifier: dir,
  displayName: name,
  location: `/demo/${browserId}/${dir}`,
  available: true,
});

const browser = (
  id: string,
  name: string,
  engine: Browser["engine"],
  profiles: BrowserProfile[],
  profileSupport: Browser["profileSupport"] = "supported",
): Browser => ({
  id,
  name,
  engine,
  bundleId: `demo.${id}`,
  installed: true,
  appPath: `/Applications/${name}.app`,
  executablePath: `/Applications/${name}.app/Contents/MacOS/${name}`,
  profileSupport,
  profiles,
  profileError: null,
});

export const chrome = browser(
  "chrome",
  "Google Chrome",
  "chromium",
  [
    "Personal",
    "Work",
    "Client: Acme",
    "Open source",
    "Testing",
    "Side project",
    "Design reviews",
  ].map((name, i) => profile("chrome", i === 0 ? "Default" : `Profile ${i}`, name)),
);

export const brave = browser("brave", "Brave", "chromium", [
  profile("brave", "Default", "Default"),
]);

export const safari = browser("safari", "Safari", "safari", [], "unsupported");

export const demoBrowsers = [chrome, brave, safari];

export const demoUrl = "https://github.com/login/oauth/authorize?client_id=demo&state=demo-state";

export const repoUrl = "github.com/IanMugwe/browser_pick";
