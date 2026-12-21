import { describe, expect, it } from "vitest";
import { formatApiErrorDetail } from "@/lib/api";

describe("formatApiErrorDetail", () => {
  it("passes a plain string detail through", () => {
    expect(formatApiErrorDetail({ detail: "Patient not found" }, "Not Found")).toBe("Patient not found");
  });

  it("turns a FastAPI 422 array into readable text, never [object Object]", () => {
    const body = {
      detail: [
        { loc: ["body", "name"], msg: "Field required", type: "missing" },
        { loc: ["body", "age"], msg: "Input should be greater than or equal to 0", type: "greater_than_equal" },
      ],
    };
    const text = formatApiErrorDetail(body, "Unprocessable Entity");
    expect(text).toBe("Name: Field required · Age: Input should be greater than or equal to 0");
    expect(text).not.toContain("[object Object]");
  });

  it("uses the parent field name for list items", () => {
    const body = { detail: [{ loc: ["body", "medicine_names", 0], msg: "String too short" }] };
    expect(formatApiErrorDetail(body, "x")).toBe("String too short");
  });

  it("falls back to status text for an empty or malformed body", () => {
    expect(formatApiErrorDetail(null, "Bad Gateway")).toBe("Bad Gateway");
    expect(formatApiErrorDetail({ detail: [{ foo: 1 }] }, "Bad Request")).toBe("Bad Request");
    expect(formatApiErrorDetail({}, "")).toBe("Request failed.");
  });
});
