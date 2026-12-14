import { describe, expect, it } from "vitest";
import { brave, chrome, firefox, safari } from "../test/fixtures";
import {
  defaultProfileId,
  initialSelection,
  selectableBrowsers,
  selectableProfiles,
} from "./selection";

describe("selection rules", () => {
  it("offers installed browsers only, in discovery order", () => {
    const ids = selectableBrowsers([chrome(), brave(), firefox(), safari()]).map((b) => b.id);
    expect(ids).toEqual(["chrome", "brave", "safari"]);
  });

  it("offers available profiles only", () => {
    expect(selectableProfiles(chrome()).map((p) => p.displayName)).toEqual(["Personal", "Work"]);
  });

  it("offers no profiles when the browser doesn't support them", () => {
    expect(selectableProfiles(safari())).toEqual([]);
  });

  it("defaults to the first available profile", () => {
    expect(defaultProfileId(chrome())).toBe("chrome:Default");
    expect(
      defaultProfileId(
        chrome({
          profiles: [{ ...chrome().profiles[2]!, available: false }, chrome().profiles[1]!],
        }),
      ),
    ).toBe("chrome:Profile 1");
    expect(defaultProfileId(safari())).toBeNull();
  });

  it("starts with the first installed browser, its default profile, and remember off", () => {
    expect(initialSelection([firefox(), chrome(), safari()])).toEqual({
      browserId: "chrome",
      profileId: "chrome:Default",
      remember: false,
    });
  });

  it("has no initial selection when nothing is installed", () => {
    expect(initialSelection([firefox()])).toBeNull();
  });
});
