import { describe, expect, it } from "vitest";
import { passwordProblem, safeNext, validateRegister } from "@/lib/app/validation";

describe("validation", () => {
  it("only follows links inside the app after login", () => {
    expect(safeNext("/app/reports/1", "/app")).toBe("/app/reports/1");
    for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)"]) {
      expect(safeNext(bad, "/app")).toBe("/app");
    }
  });

  it("matches the backend's password rule", () => {
    expect(passwordProblem("short1")).toMatch(/10/);
    expect(passwordProblem("onlyletters")).toMatch(/number/);
    expect(passwordProblem("longenough1")).toBeNull();
  });

  it("asks for every required sign-up field", () => {
    const errors = validateRegister({ name: " ", email: "x", password: "", acceptTerms: false, healthConsent: false });
    expect(Object.keys(errors).sort()).toEqual(["acceptTerms", "email", "healthConsent", "name", "password"]);
  });
});
