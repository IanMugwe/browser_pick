import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  askEveryTime,
  discoverBrowsers,
  finishRequest,
  getAppInfo,
  getDefaultBrowserStatus,
  getQueue,
  getRouting,
  onQueueChanged,
  openRequest,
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
  openRequest: vi.fn(),
  getRouting: vi.fn(),
  askEveryTime: vi.fn(),
}));

const mocked = {
  getAppInfo: vi.mocked(getAppInfo),
  discoverBrowsers: vi.mocked(discoverBrowsers),
  getQueue: vi.mocked(getQueue),
  finishRequest: vi.mocked(finishRequest),
  onQueueChanged: vi.mocked(onQueueChanged),
  getDefaultBrowserStatus: vi.mocked(getDefaultBrowserStatus),
  setAsDefaultBrowser: vi.mocked(setAsDefaultBrowser),
  openRequest: vi.mocked(openRequest),
  getRouting: vi.mocked(getRouting),
  askEveryTime: vi.mocked(askEveryTime),
};

const ASK = { routingMode: "ask", remembered: null, problem: null } as const;

/** Sends a queue event to the page, as the backend would. */
let emitQueue: (snapshot: QueueSnapshot) => void;
const unlisten = vi.fn();

function link(
  id: number,
  url: string,
  pending = 1,
  extra: Partial<Extract<CurrentRequest, { kind: "link" }>> = {},
): CurrentRequest {
  return {
    kind: "link",
    id,
    url,
    pending,
    receivedAt: 0,
    state: "ask",
    automatic: false,
    notice: null,
    local: false,
    ...extra,
  };
}

const REQUEST_STATE = { state: "ask", automatic: false, notice: null } as const;

beforeEach(() => {
  for (const fn of Object.values(mocked)) fn.mockReset();
  unlisten.mockReset();
  mocked.getAppInfo.mockResolvedValue({ name: "Browser Pick", version: "0.1.0" });
  mocked.discoverBrowsers.mockResolvedValue([chrome(), safari()]);
  mocked.getQueue.mockResolvedValue({ revision: 0, current: null });
  mocked.finishRequest.mockResolvedValue(true);
  mocked.getDefaultBrowserStatus.mockResolvedValue({ isDefault: false, canBecomeDefault: true });
  mocked.openRequest.mockResolvedValue(undefined);
  mocked.getRouting.mockResolvedValue(ASK);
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
  it("offers to become the default browser", async () => {
    render(<RouterPage />);
    expect(await screen.findByText("Browser Pick isn't your default browser.")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("won't open");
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
        ...REQUEST_STATE,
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
        ...REQUEST_STATE,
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

describe("RouterPage: opening links", () => {
  it("Open Link opens the chosen browser and profile, then moves on", async () => {
    const user = userEvent.setup();
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Open Link" }));
    expect(mocked.openRequest).toHaveBeenCalledWith(1, {
      browserId: "chrome",
      profileId: "chrome:Default",
      remember: false,
    });
    expect(mocked.finishRequest).not.toHaveBeenCalled();
    expect(await screen.findByText("Version 0.1.0")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
  });

  it("disables the form while opening", async () => {
    const user = userEvent.setup();
    mocked.openRequest.mockReturnValue(new Promise(() => {}));
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Open Link" }));
    expect(screen.getByRole("button", { name: "Opening…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Safari/ })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(mocked.finishRequest).not.toHaveBeenCalled();
  });

  it("a failed launch keeps the link and says so", async () => {
    const user = userEvent.setup();
    mocked.openRequest.mockRejectedValueOnce({
      code: "launchFailed",
      message: "Safari couldn't be opened",
    });
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    await user.click(await screen.findByRole("radio", { name: /Safari/ }));
    await user.click(screen.getByRole("button", { name: "Open Link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Safari couldn't be opened. Try again or choose another browser.",
    );
    expect(screen.getByRole("radio", { name: /Safari/ })).toBeChecked();

    await user.click(screen.getByRole("button", { name: "Open Link" }));
    expect(mocked.openRequest).toHaveBeenCalledTimes(2);
    expect(await screen.findByText("Version 0.1.0")).toBeInTheDocument();
  });

  it("shows why a choice can't be used", async () => {
    const user = userEvent.setup();
    mocked.openRequest.mockRejectedValueOnce({
      code: "selectionUnavailable",
      message: "that Google Chrome profile no longer exists",
    });
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Open Link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That Google Chrome profile no longer exists.",
    );
  });

  it("remembering a choice updates the routing panel", async () => {
    const user = userEvent.setup();
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    await user.click(await screen.findByRole("checkbox", { name: "Remember my choice" }));
    mocked.getRouting.mockResolvedValue({
      routingMode: "remembered",
      remembered: { browserId: "chrome", profileId: "chrome:Default" },
      problem: null,
    });
    await user.click(screen.getByRole("button", { name: "Open Link" }));
    expect(mocked.openRequest).toHaveBeenCalledWith(1, {
      browserId: "chrome",
      profileId: "chrome:Default",
      remember: true,
    });
    expect(
      await screen.findByText(/Links open in Google Chrome \(Personal\) without asking/),
    ).toBeInTheDocument();
  });

  it("says when the link opened but the choice wasn't saved", async () => {
    const user = userEvent.setup();
    mocked.openRequest.mockRejectedValueOnce({
      code: "choiceNotSaved",
      message: "the link was opened, but Browser Pick couldn't save its preferences",
    });
    mocked.getQueue.mockResolvedValue({ revision: 1, current: link(1, "https://example.com/") });
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Open Link" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "The link was opened, but Browser Pick couldn't save its preferences.",
    );
  });

  it("shows the backend's notice when the remembered choice couldn't be used", async () => {
    const notice = "Your remembered choice couldn't be used: Brave isn't installed.";
    mocked.getQueue.mockResolvedValue({
      revision: 2,
      current: link(1, "https://example.com/", 1, { notice }),
    });
    render(<RouterPage />);
    expect(await screen.findByRole("status")).toHaveTextContent(notice);
  });

  it("labels local addresses", async () => {
    mocked.getQueue.mockResolvedValue({
      revision: 1,
      current: link(1, "http://localhost:1455/callback?code=x", 1, { local: true }),
    });
    render(<RouterPage />);
    expect(await screen.findByText(/This address is on your Mac/)).toBeInTheDocument();
  });

  it("shows a status line, not the form, while opening automatically", async () => {
    mocked.getQueue.mockResolvedValue({
      revision: 2,
      current: link(1, "https://example.com/", 1, { state: "opening", automatic: true }),
    });
    render(<RouterPage />);
    expect(
      await screen.findByText("Opening a link with your remembered choice…"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
  });

  it("the development preview never opens anything", async () => {
    vi.stubEnv("VITE_PREVIEW_URL", "https://github.com/login");
    const user = userEvent.setup();
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Open Link" }));
    expect(mocked.openRequest).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "This was a development preview, so the sample link was not opened.",
    );
  });
});

describe("RouterPage: remembered choice", () => {
  it("says links are asked about by default", async () => {
    render(<RouterPage />);
    expect(
      await screen.findByText("Browser Pick asks where to open each link."),
    ).toBeInTheDocument();
  });

  it("Ask Every Time forgets the remembered choice", async () => {
    const user = userEvent.setup();
    mocked.getRouting.mockResolvedValue({
      routingMode: "remembered",
      remembered: { browserId: "safari", profileId: null },
      problem: null,
    });
    mocked.askEveryTime.mockResolvedValue(ASK);
    render(<RouterPage />);
    expect(await screen.findByText(/Links open in Safari without asking/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Ask Every Time" }));
    expect(mocked.askEveryTime).toHaveBeenCalled();
    expect(
      await screen.findByText("Browser Pick asks where to open each link."),
    ).toBeInTheDocument();
  });

  it("reports damaged preferences", async () => {
    mocked.getRouting.mockResolvedValue({
      ...ASK,
      problem: "Browser Pick's saved preferences are damaged",
    });
    render(<RouterPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Browser Pick's saved preferences are damaged. Browser Pick will ask every time",
    );
  });

  it("reports a failed reset", async () => {
    const user = userEvent.setup();
    mocked.getRouting.mockResolvedValue({
      routingMode: "remembered",
      remembered: { browserId: "safari", profileId: null },
      problem: null,
    });
    mocked.askEveryTime.mockRejectedValue({
      code: "preferencesNotSaved",
      message: "Browser Pick couldn't save its preferences",
    });
    render(<RouterPage />);
    await user.click(await screen.findByRole("button", { name: "Ask Every Time" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Browser Pick couldn't save its preferences.",
    );
    expect(screen.getByText(/Links open in Safari without asking/)).toBeInTheDocument();
  });
});
