import { describe, expect, it } from "vitest";
import { describeUrl, shorten } from "./url";

describe("describeUrl", () => {
  it("shows host and path", () => {
    expect(describeUrl("https://github.com/login/device")).toEqual({
      valid: true,
      host: "github.com",
      shortUrl: "github.com/login/device",
      hasHiddenParts: false,
    });
  });

  it("never shows the query string or fragment", () => {
    const d = describeUrl(
      "https://accounts.example.com/o/oauth2/auth?client_id=abc&code=SECRET123#token=XYZ",
    );
    expect(d).toMatchObject({ valid: true, hasHiddenParts: true });
    expect(JSON.stringify(d)).not.toContain("SECRET123");
    expect(JSON.stringify(d)).not.toContain("XYZ");
    expect(JSON.stringify(d)).not.toContain("client_id");
  });

  it("omits a bare trailing slash", () => {
    expect(describeUrl("https://example.com/")).toMatchObject({ shortUrl: "example.com" });
  });

  it("keeps non-default ports, which matter for localhost sign-in callbacks", () => {
    expect(describeUrl("http://localhost:8123/callback")).toMatchObject({
      host: "localhost:8123",
      shortUrl: "localhost:8123/callback",
    });
  });

  it("does not show user names or passwords embedded in the URL", () => {
    const d = describeUrl("https://alice:hunter2@example.com/path");
    expect(JSON.stringify(d)).not.toContain("alice");
    expect(JSON.stringify(d)).not.toContain("hunter2");
  });

  it("shows international domains in punycode so look-alikes stand out", () => {
    expect(describeUrl("https://аpple.com/")).toMatchObject({ host: "xn--pple-43d.com" });
  });

  it("shortens long paths in the middle", () => {
    const d = describeUrl(`https://example.com/${"a".repeat(100)}/end`);
    expect(d.valid && d.shortUrl.length).toBe(56);
    expect(d.valid && d.shortUrl).toMatch(/^example\.com\/a+…a+\/end$/);
  });

  it.each(["not a url", "ftp://example.com/file", "javascript:alert(1)", "file:///etc/passwd", ""])(
    "rejects %j",
    (raw) => {
      expect(describeUrl(raw)).toEqual({ valid: false });
    },
  );
});

describe("shorten", () => {
  it("leaves short text alone", () => {
    expect(shorten("abc", 5)).toBe("abc");
  });

  it("produces exactly the maximum length", () => {
    expect(shorten("abcdefghij", 5)).toHaveLength(5);
  });
});
