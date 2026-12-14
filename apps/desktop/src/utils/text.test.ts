import { describe, expect, it } from "vitest";
import { sentence } from "./text";

describe("sentence", () => {
  it("capitalises and ends with a full stop", () => {
    expect(sentence("firefox isn't installed")).toBe("Firefox isn't installed.");
  });

  it("keeps existing punctuation", () => {
    expect(sentence("Done!")).toBe("Done!");
    expect(sentence("  ok.  ")).toBe("Ok.");
  });

  it("handles empty text", () => {
    expect(sentence("")).toBe("");
  });
});
