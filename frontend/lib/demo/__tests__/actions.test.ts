import { describe, expect, it } from "vitest";
import { SEED } from "@/lib/demo/seed";
import { addMedication, addProfile, approveRule, changePlan, deleteProfile, inviteCaregiver, isError, publishRule, runCheck } from "@/lib/demo/actions";

const now = "2026-12-21T10:00:00.000Z";

describe("demo actions", () => {
  it("enforces the plan's profile limit", () => {
    const free = { ...SEED, plan: "free" as const };
    const r = addProfile(free, { name: "New", dob: "2000-01-01", sex: "other", conditions: [], allergies: [], isManaged: true, relation: null }, now);
    expect(isError(r) && r.error).toMatch(/free plan allows 1/);
  });

  it("deleting a profile cascades to its data", () => {
    const s = deleteProfile(SEED, "p-mother", now);
    expect(s.profiles.find((p) => p.id === "p-mother")).toBeUndefined();
    expect(s.medications.some((m) => m.profileId === "p-mother")).toBe(false);
    expect(s.reports.some((r) => r.profileId === "p-mother")).toBe(false);
    expect(s.grants.some((g) => g.profileId === "p-mother")).toBe(false);
    expect(s.audit[0].action).toBe("deleted profile");
  });

  it("rejects duplicate current medicines by generic name", () => {
    const r = addMedication(SEED, "p-mother", { rawName: "Warfarin", strength: "", form: "tablet", times: [], withFood: false }, now);
    expect(isError(r) && r.error).toMatch(/already/);
  });

  it("runCheck stores a report, audits it and raises a high-risk alert", () => {
    const { state, report } = runCheck(SEED, "p-self", [
      { name: "Coumadin", generic: "warfarin", confidence: "exact" },
      { name: "Aspirin", generic: "aspirin", confidence: "exact" },
    ], "manual", now);
    expect(report.overall).toBe("high");
    expect(state.reports[0].id).toBe(report.id);
    expect(state.notifications[0].tone).toBe("danger");
    expect(state.audit[0].action).toBe("generated report");
  });

  it("maker-checker: the author cannot approve; publish needs approval", () => {
    expect(isError(approveRule(SEED, "d1", "Dr. Meera (clinical admin)", now))).toBe(true);
    expect(isError(publishRule(SEED, "d1", now))).toBe(true);
    const approved = approveRule(SEED, "d1", "Rahul (super admin)", now);
    if (isError(approved)) throw new Error(approved.error);
    const published = publishRule(approved, "d1", now);
    if (isError(published)) throw new Error(published.error);
    expect(published.ruleDrafts.find((d) => d.id === "d1")?.status).toBe("published");
  });

  it("validates caregiver invites", () => {
    expect(isError(inviteCaregiver(SEED, { name: "X", email: "bad", profileId: "p-self", scopes: ["view"], expiresAt: "2027-01-01" }, now))).toBe(true);
    expect(isError(inviteCaregiver(SEED, { name: "X", email: "x@y.com", profileId: "p-self", scopes: [], expiresAt: "2027-01-01" }, now))).toBe(true);
  });

  it("upgrading creates an invoice, downgrading to free does not", () => {
    expect(changePlan(SEED, "premium", "monthly", now).invoices[0].amountPaise).toBe(14900);
    expect(changePlan(SEED, "free", "monthly", now).invoices).toEqual(SEED.invoices);
  });
});
