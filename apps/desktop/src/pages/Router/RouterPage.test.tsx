import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import RouterPage from "./RouterPage";
import { getAppInfo } from "../../services/tauri";

vi.mock("../../services/tauri", () => ({
  getAppInfo: vi.fn(),
}));

const mockedGetAppInfo = vi.mocked(getAppInfo);

describe("RouterPage", () => {
  beforeEach(() => {
    mockedGetAppInfo.mockReset();
  });

  it("shows a loading state before the backend responds", () => {
    mockedGetAppInfo.mockReturnValue(new Promise(() => {}));
    render(<RouterPage />);
    expect(screen.getByText("Connecting to backend…")).toBeInTheDocument();
  });

  it("shows the version reported by the backend", async () => {
    mockedGetAppInfo.mockResolvedValue({ name: "Browser Pick", version: "0.1.0" });
    render(<RouterPage />);
    expect(await screen.findByText("Version 0.1.0")).toBeInTheDocument();
  });

  it("shows an error when the backend call fails", async () => {
    mockedGetAppInfo.mockRejectedValue(new Error("ipc unavailable"));
    render(<RouterPage />);
    expect(await screen.findByText("Could not reach the application backend.")).toBeInTheDocument();
  });

  it("states honestly that routing is not implemented yet", () => {
    mockedGetAppInfo.mockReturnValue(new Promise(() => {}));
    render(<RouterPage />);
    expect(screen.getByText(/Link routing is not available yet/)).toBeInTheDocument();
  });
});
