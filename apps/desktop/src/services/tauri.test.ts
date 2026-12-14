import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { discoverBrowsers, getAppInfo } from "./tauri";
import type { Browser } from "../types/browser";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));

const mockedInvoke = vi.mocked(invoke);

describe("tauri service", () => {
  beforeEach(() => {
    mockedInvoke.mockReset();
  });

  it("getAppInfo calls the get_app_info command", async () => {
    mockedInvoke.mockResolvedValue({ name: "Browser Pick", version: "0.1.0" });
    await expect(getAppInfo()).resolves.toEqual({ name: "Browser Pick", version: "0.1.0" });
    expect(mockedInvoke).toHaveBeenCalledWith("get_app_info");
  });

  it("discoverBrowsers calls the discover_browsers command and returns its result", async () => {
    const browsers: Browser[] = [
      {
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
      },
    ];
    mockedInvoke.mockResolvedValue(browsers);
    await expect(discoverBrowsers()).resolves.toEqual(browsers);
    expect(mockedInvoke).toHaveBeenCalledWith("discover_browsers");
  });

  it("discoverBrowsers passes backend errors through", async () => {
    const error = { code: "appSupportDirUnavailable", message: "not found" };
    mockedInvoke.mockRejectedValue(error);
    await expect(discoverBrowsers()).rejects.toEqual(error);
  });
});
