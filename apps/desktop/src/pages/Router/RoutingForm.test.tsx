import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { brave, chrome, firefox, profile, safari } from "../../test/fixtures";
import type { Browser } from "../../types/browser";
import RoutingForm from "./RoutingForm";

const URL_WITH_SECRET = "https://github.com/login/oauth/authorize?code=SECRET123";

function setup(
  browsers: Browser[] = [chrome(), brave(), firefox(), safari()],
  url = URL_WITH_SECRET,
  pending = 1,
) {
  const onOpen = vi.fn();
  const onCancel = vi.fn();
  const user = userEvent.setup();
  render(
    <RoutingForm
      url={url}
      pending={pending}
      browsers={browsers}
      onOpen={onOpen}
      onCancel={onCancel}
    />,
  );
  return { onOpen, onCancel, user };
}

const browserGroup = () => screen.getByRole("group", { name: "Browser" });
const profileGroup = () => screen.getByRole("group", { name: /^Profile/ });

describe("RoutingForm", () => {
  it("shows the destination without the query string", () => {
    setup();
    const preview = screen.getByRole("region", { name: "Link to open" });
    expect(within(preview).getByText("github.com")).toBeInTheDocument();
    expect(within(preview).getByText(/github\.com\/login\/oauth\/authorize/)).toBeInTheDocument();
    expect(within(preview).getByText(/details hidden/)).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("SECRET123");
  });

  it("lists installed browsers only, with a profile summary", () => {
    setup();
    const radios = within(browserGroup()).getAllByRole("radio");
    expect(radios.map((r) => r.closest("label")?.textContent)).toEqual([
      "Google Chrome2 profiles",
      "Brave1 profile",
      "SafariUses its current profile",
    ]);
  });

  it("preselects the first browser and its first available profile", () => {
    setup();
    expect(within(browserGroup()).getByRole("radio", { name: /Google Chrome/ })).toBeChecked();
    expect(within(profileGroup()).getByRole("radio", { name: "Personal" })).toBeChecked();
  });

  it("lists only available profiles", () => {
    setup();
    const names = within(profileGroup())
      .getAllByRole("radio")
      .map((r) => r.closest("label")?.textContent);
    expect(names).toEqual(["Personal", "Work"]);
  });

  it("opens with the chosen browser, profile and remember setting", async () => {
    const { user, onOpen } = setup();
    await user.click(within(profileGroup()).getByRole("radio", { name: "Work" }));
    await user.click(screen.getByRole("checkbox", { name: "Remember my choice" }));
    await user.click(screen.getByRole("button", { name: "Open Link" }));
    expect(onOpen).toHaveBeenCalledWith({
      browserId: "chrome",
      profileId: "chrome:Profile 1",
      remember: true,
    });
  });

  it("switching browser shows that browser's profiles and selects its default", async () => {
    const { user, onOpen } = setup();
    await user.click(within(browserGroup()).getByRole("radio", { name: /Brave/ }));
    expect(within(profileGroup()).getByRole("radio", { name: "Brave Personal" })).toBeChecked();
    await user.click(screen.getByRole("button", { name: "Open Link" }));
    expect(onOpen).toHaveBeenCalledWith({
      browserId: "brave",
      profileId: "brave:Default",
      remember: false,
    });
  });

  it("keeps Remember my choice when switching browser", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("checkbox", { name: "Remember my choice" }));
    await user.click(within(browserGroup()).getByRole("radio", { name: /Brave/ }));
    expect(screen.getByRole("checkbox", { name: "Remember my choice" })).toBeChecked();
  });

  it("explains that Safari opens in its current profile and opens with no profile", async () => {
    const { user, onOpen } = setup();
    await user.click(within(browserGroup()).getByRole("radio", { name: /Safari/ }));
    expect(within(profileGroup()).queryAllByRole("radio")).toHaveLength(0);
    expect(
      within(profileGroup()).getByText(/opens in Safari's current profile/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open Link" }));
    expect(onOpen).toHaveBeenCalledWith({ browserId: "safari", profileId: null, remember: false });
  });

  it("explains when a browser's profiles couldn't be read", () => {
    setup([
      chrome({
        profiles: [],
        profileError: "the browser's profile list could not be read",
      }),
    ]);
    expect(within(browserGroup()).getByText("Profiles unavailable")).toBeInTheDocument();
    expect(
      within(profileGroup()).getByText(/couldn't read Google Chrome's profiles/),
    ).toBeInTheDocument();
  });

  it("explains when a browser has no profiles yet", () => {
    setup([brave({ profiles: [] })]);
    expect(within(profileGroup()).getByText(/No Brave profiles were found/)).toBeInTheDocument();
  });

  it("explains when no supported browser is installed and cannot open", () => {
    setup([firefox()]);
    expect(screen.getByRole("alert")).toHaveTextContent("No supported browsers are installed");
    expect(screen.getByRole("button", { name: "Open Link" })).toBeDisabled();
  });

  it("Enter opens the link", async () => {
    const { user, onOpen } = setup();
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it("Open Link has focus so Enter works straight away", () => {
    setup();
    expect(screen.getByRole("button", { name: "Open Link" })).toHaveFocus();
  });

  it("Cancel and Escape cancel without opening", async () => {
    const { user, onOpen, onCancel } = setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await user.keyboard("{Escape}");
    expect(onCancel).toHaveBeenCalledTimes(2);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("says how many more links are waiting", () => {
    setup(undefined, undefined, 3);
    expect(screen.getByText("2 more links waiting")).toBeInTheDocument();
  });

  it("uses the singular for one more link", () => {
    setup(undefined, undefined, 2);
    expect(screen.getByText("1 more link waiting")).toBeInTheDocument();
  });

  it("says nothing about waiting links when this is the only one", () => {
    setup();
    expect(screen.queryByText(/more link/)).not.toBeInTheDocument();
  });

  it("shows a safe message for a link that can't be displayed", () => {
    setup(undefined, "javascript:alert(1)");
    expect(screen.getByText("This link can't be shown")).toBeInTheDocument();
    expect(document.body.textContent).not.toContain("alert(1)");
  });

  describe("with many profiles", () => {
    const names = ["Personal", "Work", "Client A", "Client B", "Testing", "Side project", "Work 2"];
    const many = () =>
      chrome({ profiles: names.map((n, i) => profile("chrome", `Profile ${i}`, n)) });

    it("shows how many profiles there are and offers a search box", () => {
      setup([many()]);
      expect(screen.getByRole("group", { name: "Profile · 7" })).toBeInTheDocument();
      expect(screen.getByRole("searchbox", { name: "Find a profile" })).toBeInTheDocument();
      expect(screen.getAllByRole("radio", { name: /./ }).length).toBe(1 + names.length);
    });

    it("typing narrows the list and selects the first match; Enter opens it", async () => {
      const { user, onOpen } = setup([many()]);
      await user.type(screen.getByRole("searchbox", { name: "Find a profile" }), "work{Enter}");
      const group = screen.getByRole("group", { name: "Profile · 7" });
      expect(
        within(group)
          .getAllByRole("radio")
          .map((r) => r.getAttribute("value")),
      ).toEqual(["chrome:Profile 1", "chrome:Profile 6"]);
      expect(onOpen).toHaveBeenCalledWith({
        browserId: "chrome",
        profileId: "chrome:Profile 1",
        remember: false,
      });
    });

    it("keeps the chosen profile while it still matches", async () => {
      const { user, onOpen } = setup([many()]);
      await user.click(screen.getByRole("radio", { name: "Work 2" }));
      await user.type(screen.getByRole("searchbox", { name: "Find a profile" }), "wor");
      await user.click(screen.getByRole("button", { name: "Open Link" }));
      expect(onOpen).toHaveBeenCalledWith(
        expect.objectContaining({ profileId: "chrome:Profile 6" }),
      );
    });

    it("says when nothing matches", async () => {
      const { user } = setup([many()]);
      await user.type(screen.getByRole("searchbox", { name: "Find a profile" }), "zzz");
      expect(screen.getByText("No Google Chrome profile matches “zzz”.")).toBeInTheDocument();
    });
  });

  it("has no search box with few profiles", () => {
    setup([chrome()]);
    expect(screen.queryByRole("searchbox")).not.toBeInTheDocument();
  });
});
