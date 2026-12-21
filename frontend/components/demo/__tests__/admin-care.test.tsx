import { describe, expect, it } from "vitest";
import { maskEmail } from "@/components/demo/AdminConsole";
import { daysUntil } from "@/components/demo/CareDashboard";
import { runGoldenSet } from "@/lib/demo/engine";

describe("maskEmail", () => {
  it("hides most of the user and host", () => {
    expect(maskEmail("asha.kumar@example.com")).toBe("a***@e******.com");
  });
  it("does not leak the local part for short or odd addresses", () => {
    expect(maskEmail("a@b.c")).toBe("a***@b*.c");
    expect(maskEmail("nodomain")).not.toContain("nodomain");
  });
});

describe("daysUntil", () => {
  it("rounds partial days up", () => {
    expect(daysUntil("2026-12-31", new Date("2026-12-21T12:00:00Z"))).toBe(10);
  });
});

describe("golden set", () => {
  it("every curated pair returns its own severity in both orders", () => {
    const g = runGoldenSet();
    expect(g.length).toBe(25);
    expect(g.filter((x) => !x.pass)).toEqual([]);
  });
});
