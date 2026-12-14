import type { Browser, BrowserProfile } from "../types/browser";

export function profile(
  browserId: string,
  identifier: string,
  displayName: string,
  available = true,
): BrowserProfile {
  return {
    id: `${browserId}:${identifier}`,
    browserId,
    profileIdentifier: identifier,
    displayName,
    location: `/profiles/${browserId}/${identifier}`,
    available,
  };
}

export function chrome(overrides: Partial<Browser> = {}): Browser {
  return {
    id: "chrome",
    name: "Google Chrome",
    engine: "chromium",
    bundleId: "com.google.Chrome",
    installed: true,
    appPath: "/Applications/Google Chrome.app",
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    profileSupport: "supported",
    profiles: [
      profile("chrome", "Default", "Personal"),
      profile("chrome", "Profile 1", "Work"),
      profile("chrome", "Profile 2", "Old", false),
    ],
    profileError: null,
    ...overrides,
  };
}

export function brave(overrides: Partial<Browser> = {}): Browser {
  return {
    id: "brave",
    name: "Brave",
    engine: "chromium",
    bundleId: "com.brave.Browser",
    installed: true,
    appPath: "/Applications/Brave Browser.app",
    executablePath: "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    profileSupport: "supported",
    profiles: [profile("brave", "Default", "Brave Personal")],
    profileError: null,
    ...overrides,
  };
}

export function firefox(overrides: Partial<Browser> = {}): Browser {
  return {
    id: "firefox",
    name: "Firefox",
    engine: "firefox",
    bundleId: "org.mozilla.firefox",
    installed: false,
    appPath: null,
    executablePath: null,
    profileSupport: "supported",
    profiles: [],
    profileError: null,
    ...overrides,
  };
}

export function safari(overrides: Partial<Browser> = {}): Browser {
  return {
    id: "safari",
    name: "Safari",
    engine: "safari",
    bundleId: "com.apple.Safari",
    installed: true,
    appPath: "/Applications/Safari.app",
    executablePath: "/Applications/Safari.app/Contents/MacOS/Safari",
    profileSupport: "unsupported",
    profiles: [],
    profileError: null,
    ...overrides,
  };
}
