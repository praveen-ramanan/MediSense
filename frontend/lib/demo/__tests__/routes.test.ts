import { describe, expect, it } from "vitest";
import { reportHref } from "@/lib/demo/routes";

describe("reportHref", () => {
  it("links to the static report page with the id in the query string", () => {
    expect(reportHref("r-abc123")).toBe("/app/reports/view?id=r-abc123");
  });

  it("encodes characters that would break the URL", () => {
    expect(reportHref("a&b c")).toBe("/app/reports/view?id=a%26b%20c");
  });
});
