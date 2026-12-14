import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  discoverBrowsers,
  finishRequest,
  getAppInfo,
  getDefaultBrowserStatus,
  getQueue,
  onQueueChanged,
  setAsDefaultBrowser,
} from "../../services/tauri";
import { chrome, safari } from "../../test/fixtures";
import type { CurrentRequest, QueueSnapshot } from "../../types/request";
import RouterPage from "./RouterPage";

vi.mock("../../services/tauri", () => ({
  getAppInfo: vi.fn(),
  discoverBrowsers: vi.fn(),
  getQueue: vi.fn(),
  finishRequest: vi.fn(),
  onQueueChanged: vi.fn(),
  getDefaultBrowserStatus: vi.fn(),
  setAsDefaultBrowser: vi.fn(),
}));

const mocked = {
  getAppInfo: vi.mocked(getAppInfo),
  discoverBrowsers: vi.mocked(discoverBrowsers),
  getQueue: vi.mocked(getQueue),
  finishRequest: vi.mocked(finishRequest),
  onQueueChanged: vi.mocked(onQueueChanged),
  getDefaultBrowserStatus: vi.mocked(getDefaultBrowserStatus),
  setAsDefaultBrowser: vi.mocked(setAsDefaultBrowser),
};

/** Sends a queue event to the page, as the backend would. */
let emitQueue: (snapshot: QueueSnapshot) => void;
const unlisten = vi.fn();

function link(id: number, url: string, pending = 1): CurrentRequest {
  return { kind: "link", id, url, pending, receivedAt: 0 };
}

beforeEach(() => {
  for (const fn of Object.values(mocked)) fn.mockReset();
  unlisten.mockReset();
  mocked.getAppInfo.mockResolvedValue({ name: "Browser Pick", version: "0.1.0" });
  mocked.discoverBrowsers.mockResolvedValue([chrome(), safari()]);
  mocked.getQueue.mockResolvedValue({ revision: 0, current: null });
  mocked.finishRequest.mockResolvedValue(true);
  mocked.getDefaultBrowserStatus.mockResolvedValue({ isDefault: false, canBecomeDefault: true });
  mocked.onQueueChanged.mockImplementation((handler) => {
    emitQueue = (snapshot) => act(() => handler(snapshot));
    return Promise.resolve(unlisten);
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("RouterPage: status screen", () => {
  it("shows a loading state before the backend responds", () => {
    mocked.getAppInfo.mockReturnValue(new Promise(() => {}));
    render(<RouterPage />);
    expect(screen.getByText("Connecting to backend…")).toBeInTheDocument();
  });

  it("shows the version reported by the backend", async () => {
    render(<RouterPage />);
    expect(await screen.findByText("Version 0.1.0")).toBeInTheDocument();
  });

  it("shows an error when the backend call fails", async () => {
    mocked.getAppInfo.mockRejectedValue(new Error("ipc unavailable"));
    render(<RouterPage />);
    expect(await screen.findByText("Could not reach the application backend.")).toBeInTheDocument();
  });

  it("shows the backend's message when discovery fails", async () => {
    mocked.discoverBrowsers.mockRejectedValue({
      code: "appSupportDirUnavailable",
      message: "the user's Application Support folder could not be found",
    });
    render(<RouterPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Browser Pick couldn't look for browsers: the user's Application Support folder could not be found.",
    );
  });

  it("does not show unexpected error details", async () => {
    mocked.discoverBrowsers.mockRejectedValue(new Error("internal detail /Users/x"));
    render(<RouterPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("an unexpected error occurred");
    expect(document.body.textContent).not.toContain("internal detail");
  });
});

describe("RouterPage: default browser", () => {
  it("offers to become the default browser and warns that links won't open yet", async () => {
    render(<RouterPage />);
    expect(await screen.findByText("Browser Pick isn't your default browser.")).toBeInTheDocument();
    expect(screen.getByText(/links from other apps won't open until it is/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Make Browser Pick the Default Browser" }),
    ).toBeEnabled();
  });

  it("asks macOS and shows the new status", async () => {
    const user = userEvent.setup();
    let answer!: (s: { isDefault: boolean; canBecomeDefault: boolean }) => void;
    mocked.setAsDefaultBrowser.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    render(<RouterPage />);

    await user.click(
      await screen.findByRole("button", { name: "Make Browser Pick the Default Browser" }),
    );
    expect(screen.getByRole("button", { name: "Waiting for macOS…" })).toBeDisabled();

    await act(async () => answer({ isDefault: true, canBecomeDefault: true }));
    expect(screen.getByText("Browser Pick is your default browser.")).toBeInTheDocument();
    expect(screen.getByText(/Default web browser/)).toBeInTheDocument();
  });

  it("explains when macOS doesn't change it", async () => {
    const user = userEvent.setup();
    mocked.setAsDefaultBrowser.mockRejectedValue({
      code: "defaultBrowserNotChanged",
      message: "macOS didn't change the default browser",
    });
    render(<RouterPage />);
    await user.click(
      await screen.findByRole("button", { name: "Make Browser Pick the Default Browser" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "MacOS didn't change the default browser.",
    );
    expect(
      screen.getByRole("button", { name: "Make Browser Pick the Default Browser" }),
    ).toBeEnabled();
  });

  it("explains that development mode can't become the default", async () => {
    mocked.getDefaultBrowserStatus.mockResolvedValue({ isDefault: false, canBecomeDefault: false });
    render(<RouterPage />);
    expect(await screen.findByText(/not in development mode/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Make Browser Pick/ })).not.toBeInTheDocument();
  });
});

describe("RouterPage: received links", () => {
  it("shows a link that arrived before the window loaded", async () => {
    mocked.getQueue.mockResolvedValue({
      revision: 1,
      current: link(1, "https://github.com/login?code=SECRET"),
    });
    render(<RouterPage />);
    expect(await screen.findByRole("button", { name: "Open Link" })).toBeInTheDocument();
    expect(screen.getByText("github.com")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SECRET");
  });

  it("shows a link that arrives while the window is open", async () => {
    render(<RouterPage />);
    await screen.findByText("Version 0.1.0");
    emitQueue({ revision: 1, current: link(1, "https://example.com/") });
    expect(await screen.findByRole("button", { name: "Open Link" })).toBeInTheDocument();
  });

  it("ignores an older snapshot that arrives after a newer one", async () => {
    let reply!: (s: QueueSnapshot) => void;
    mocked.getQueue.mockReturnValue(new Promise((resolve) => (reply = resolve)));
    render(<RouterPage />);
    await vi.waitFor(() => expect(mocked.getQueue).toHaveBeenCalled());

    emitQueue({ revision: 2, current: link(1, "https://example.com/") });
    await act(async () => reply({ revision: 1, current: null }));

    expect(screen.getByRole("button", { name: "Open Link" })).toBeInTheDocument();
  });

  it("Cancel finishes the request and shows the next one", async () => {
    const user = userEvent.setup();
    mocked.getQueue.mockResolvedValue({
      revision: 2,
      current: link(1, "https://first.example/", 2),
    });
    render(<RouterPage />);
    expect(await screen.findByText("1 more link waiting")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(mocked.finishRequest).toHaveBeenCalledWith(1);
    expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();

    emitQueue({ revision: 3, current: link(2, "https://second.example/") });
    // The domain and the short URL are both "second.example" for a bare domain.
    expect(await screen.findAllByText("second.example")).toHaveLength(2);
  });

  it("Open Link says plainly that the link was not opened", async () => {
    const user = userEvent.setup();
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Open Link" }));
    expect(mocked.finishRequest).toHaveBeenCalledWith(1);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Opening links isn't available yet, so the last link was not opened.",
    );
  });

  it("each new link starts with a fresh selection", async () => {
    const user = userEvent.setup();
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://a.example/", 2) });
    render(<RouterPage />);
    await user.click(await screen.findByRole("radio", { name: /Safari/ }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    emitQueue({ revision: 2, current: link(2, "https://b.example/") });
    expect(await screen.findByRole("radio", { name: /Google Chrome/ })).toBeChecked();
  });

  it("explains a rejected link without showing it, and Dismiss moves on", async () => {
    const user = userEvent.setup();
    mocked.getQueue.mockResolvedValue({
      revision: 1,
      current: {
        kind: "rejected",
        id: 5,
        pending: 1,
        receivedAt: 0,
        reason: "unsupportedScheme",
        message:
          'Links starting with "ftp:" aren\'t supported. Browser Pick only opens web links (http and https).',
      },
    });
    render(<RouterPage />);
    expect(await screen.findByText("This link can't be opened")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent('Links starting with "ftp:"');
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(mocked.finishRequest).toHaveBeenCalledWith(5);
  });

  it("Escape dismisses a rejected link", async () => {
    const user = userEvent.setup();
    mocked.getQueue.mockResolvedValue({
      revision: 1,
      current: {
        kind: "rejected",
        id: 9,
        pending: 1,
        receivedAt: 0,
        reason: "tooLong",
        message: "The link is too long to be a valid web address.",
      },
    });
    render(<RouterPage />);
    await screen.findByText("This link can't be opened");
    await user.keyboard("{Escape}");
    expect(mocked.finishRequest).toHaveBeenCalledWith(9);
  });

  it("still shows waiting links if live updates can't be set up", async () => {
    mocked.onQueueChanged.mockRejectedValue(new Error("not allowed"));
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    expect(await screen.findByRole("button", { name: "Open Link" })).toBeInTheDocument();
  });

  it("stops listening when the window goes away", async () => {
    const { unmount } = render(<RouterPage />);
    await vi.waitFor(() => expect(mocked.getQueue).toHaveBeenCalled());
    unmount();
    expect(unlisten).toHaveBeenCalled();
  });
});

describe("RouterPage: development preview (VITE_PREVIEW_URL)", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_PREVIEW_URL", "https://github.com/login");
  });

  it("shows the selection form with discovered browsers and a preview label", async () => {
    render(<RouterPage />);
    expect(await screen.findByRole("button", { name: "Open Link" })).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent("Development preview");
    expect(screen.getByRole("radio", { name: /Google Chrome/ })).toBeChecked();
  });

  it("finishing the preview doesn't touch the backend queue", async () => {
    const user = userEvent.setup();
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(mocked.finishRequest).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
  });
});
