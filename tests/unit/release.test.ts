import { describe, expect, it } from "vitest";
import { checkRateLimit, getClientIdentifier } from "../../src/modules/security/rate-limit";

describe("release security controls", () => {
  it("allows requests below a limit", () => {
    expect(checkRateLimit("release-limit-allowed", 3, 60_000, 1000).allowed).toBe(true);
  });

  it("rejects requests over a limit", () => {
    checkRateLimit("release-limit-blocked", 1, 60_000, 2000);
    const blocked = checkRateLimit("release-limit-blocked", 1, 60_000, 3000);
    expect(blocked.allowed).toBe(false);
  });

  it("identifies a forwarded client safely", () => {
    const request = new Request("https://example.com/api/test", {
      headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    });
    expect(getClientIdentifier(request)).toBe("203.0.113.10");
  });

  it("uses a bounded fallback client identifier", () => {
    const request = new Request("https://example.com/api/test");
    expect(getClientIdentifier(request)).toBe("unknown");
  });
});
