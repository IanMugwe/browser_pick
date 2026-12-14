import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { discoverBrowsers, getAppInfo } from "../../services/tauri";
import { chrome, safari } from "../../test/fixtures";
import RouterPage from "./RouterPage";

vi.mock("../../services/tauri", () => ({
  getAppInfo: vi.fn(),
  discoverBrowsers: vi.fn(),
}));

const mockedGetAppInfo = vi.mocked(getAppInfo);
const mockedDiscover = vi.mocked(discoverBrowsers);

describe("RouterPage", () => {
  beforeEach(() => {
    mockedGetAppInfo.mockReset();
    mockedDiscover.mockReset();
    mockedGetAppInfo.mockResolvedValue({ name: "Browser Pick", version: "0.1.0" });
    mockedDiscover.mockResolvedValue([chrome(), safari()]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  describe("with no link waiting", () => {
    it("shows a loading state before the backend responds", () => {
      mockedGetAppInfo.mockReturnValue(new Promise(() => {}));
      render(<RouterPage />);
      expect(screen.getByText("Connecting to backend…")).toBeInTheDocument();
    });

    it("shows the version reported by the backend", async () => {
      render(<RouterPage />);
      expect(await screen.findByText("Version 0.1.0")).toBeInTheDocument();
    });

    it("shows an error when the backend call fails", async () => {
      mockedGetAppInfo.mockRejectedValue(new Error("ipc unavailable"));
      render(<RouterPage />);
      expect(
        await screen.findByText("Could not reach the application backend."),
      ).toBeInTheDocument();
    });

    it("states honestly that links can't be received yet", () => {
      render(<RouterPage />);
      expect(screen.getByText(/Browser Pick can't receive links yet/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
    });

    it("shows the backend's message when discovery fails", async () => {
      mockedDiscover.mockRejectedValue({
        code: "appSupportDirUnavailable",
        message: "the user's Application Support folder could not be found",
      });
      render(<RouterPage />);
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Browser Pick couldn't look for browsers: the user's Application Support folder could not be found.",
      );
    });

    it("does not show unexpected error details", async () => {
      mockedDiscover.mockRejectedValue(new Error("internal detail /Users/x"));
      render(<RouterPage />);
      expect(await screen.findByRole("alert")).toHaveTextContent("an unexpected error occurred");
      expect(document.body.textContent).not.toContain("internal detail");
    });
  });

  describe("development preview (VITE_PREVIEW_URL)", () => {
    beforeEach(() => {
      vi.stubEnv("VITE_PREVIEW_URL", "https://github.com/login");
    });

    it("shows the selection form with discovered browsers and a preview label", async () => {
      render(<RouterPage />);
      expect(await screen.findByRole("button", { name: "Open Link" })).toBeInTheDocument();
      expect(screen.getByRole("note")).toHaveTextContent("Development preview");
      expect(screen.getByRole("radio", { name: /Google Chrome/ })).toBeChecked();
    });

    it("Open Link says plainly that the link was not opened", async () => {
      const user = userEvent.setup();
      render(<RouterPage />);
      await user.click(await screen.findByRole("button", { name: "Open Link" }));
      expect(screen.getByRole("status")).toHaveTextContent(
        "Opening links isn't available yet, so this link was not opened.",
      );
      expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
    });

    it("Cancel closes the form without a message", async () => {
      const user = userEvent.setup();
      render(<RouterPage />);
      await user.click(await screen.findByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
  });
});
