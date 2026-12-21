import { describe, expect, it } from "vitest";
import { DEMO_OCR_LINES, canConfirm, parseLine, toReviewItem } from "@/lib/demo/scan";

describe("scan review", () => {
  it("parses name and strength from prescription lines", () => {
    expect(parseLine("Tab. Glucophage 500 mg  1-0-1")).toEqual({ name: "Glucophage", strength: "500 mg" });
    expect(parseLine("Cap. Xyzrol 10mg")).toEqual({ name: "Xyzrol", strength: "10mg" });
  });

  it("colours the sample lines green, amber and red", () => {
    const items = DEMO_OCR_LINES.map((l, i) => toReviewItem(`l${i}`, l.text, l.ocrConfidence));
    expect(items.map((i) => i.status)).toEqual(["amber", "green", "green", "red"]);
  });

  it("marks a good match amber when OCR confidence is low", () => {
    expect(toReviewItem("x", "Tab. Glucophage 500 mg", 40).status).toBe("amber");
  });

  it("blocks confirmation until amber items are verified, allows red", () => {
    const items = DEMO_OCR_LINES.map((l, i) => toReviewItem(`l${i}`, l.text, l.ocrConfidence));
    expect(canConfirm(items)).toBe(false);
    expect(canConfirm(items.map((i) => ({ ...i, verified: true })))).toBe(true);
    expect(canConfirm([])).toBe(false);
  });
});
