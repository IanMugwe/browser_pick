import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  QUEUE_CHANGED_EVENT,
  discoverBrowsers,
  finishRequest,
  getAppInfo,
  getDefaultBrowserStatus,
  askEveryTime,
  getQueue,
  getRouting,
  onQueueChanged,
  openRequest,
  setAsDefaultBrowser,
} from "./tauri";
import { safari } from "../test/fixtures";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));

const mockedInvoke = vi.mocked(invoke);
const mockedListen = vi.mocked(listen);

describe("tauri service", () => {
  beforeEach(() => {
    mockedInvoke.mockReset();
    mockedListen.mockReset();
  });

  it("getAppInfo calls the get_app_info command", async () => {
    mockedInvoke.mockResolvedValue({ name: "Browser Pick", version: "0.1.0" });
    await expect(getAppInfo()).resolves.toEqual({ name: "Browser Pick", version: "0.1.0" });
    expect(mockedInvoke).toHaveBeenCalledWith("get_app_info");
  });

  it("discoverBrowsers calls the discover_browsers command and returns its result", async () => {
    mockedInvoke.mockResolvedValue([safari()]);
    await expect(discoverBrowsers()).resolves.toEqual([safari()]);
    expect(mockedInvoke).toHaveBeenCalledWith("discover_browsers");
  });

  it("discoverBrowsers passes backend errors through", async () => {
    const error = { code: "appSupportDirUnavailable", message: "not found" };
    mockedInvoke.mockRejectedValue(error);
    await expect(discoverBrowsers()).rejects.toEqual(error);
  });

  it("getQueue and finishRequest call their commands", async () => {
    mockedInvoke.mockResolvedValueOnce({ revision: 0, current: null });
    await expect(getQueue()).resolves.toEqual({ revision: 0, current: null });
    expect(mockedInvoke).toHaveBeenLastCalledWith("get_queue");

    mockedInvoke.mockResolvedValueOnce(true);
    await expect(finishRequest(7)).resolves.toBe(true);
    expect(mockedInvoke).toHaveBeenLastCalledWith("finish_request", { id: 7 });
  });

  it("openRequest sends the request id and the choice", async () => {
    mockedInvoke.mockResolvedValue(null);
    await openRequest(3, { browserId: "chrome", profileId: "chrome:Profile 1", remember: true });
    expect(mockedInvoke).toHaveBeenCalledWith("open_request", {
      id: 3,
      browserId: "chrome",
      profileId: "chrome:Profile 1",
      remember: true,
    });
  });

  it("getRouting and askEveryTime call their commands", async () => {
    const ask = { routingMode: "ask", remembered: null, problem: null };
    mockedInvoke.mockResolvedValue(ask);
    await expect(getRouting()).resolves.toEqual(ask);
    expect(mockedInvoke).toHaveBeenLastCalledWith("get_routing");
    await expect(askEveryTime()).resolves.toEqual(ask);
    expect(mockedInvoke).toHaveBeenLastCalledWith("ask_every_time");
  });

  it("onQueueChanged listens to the queue event and passes its payload on", async () => {
    const unlisten = vi.fn();
    mockedListen.mockResolvedValue(unlisten);
    const handler = vi.fn();

    await expect(onQueueChanged(handler)).resolves.toBe(unlisten);
    expect(mockedListen).toHaveBeenCalledWith("routing-queue-changed", expect.any(Function));
    expect(QUEUE_CHANGED_EVENT).toBe("routing-queue-changed");

    const callback = mockedListen.mock.calls[0]![1];
    const payload = { revision: 3, current: null };
    callback({ event: QUEUE_CHANGED_EVENT, id: 1, payload });
    expect(handler).toHaveBeenCalledWith(payload);
  });

  it("default browser commands", async () => {
    const status = { isDefault: false, canBecomeDefault: true };
    mockedInvoke.mockResolvedValue(status);
    await expect(getDefaultBrowserStatus()).resolves.toEqual(status);
    expect(mockedInvoke).toHaveBeenLastCalledWith("get_default_browser_status");
    await expect(setAsDefaultBrowser()).resolves.toEqual(status);
    expect(mockedInvoke).toHaveBeenLastCalledWith("set_as_default_browser");
  });
});
