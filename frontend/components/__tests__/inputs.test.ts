import { describe, expect, it } from "vitest";
import { addUnique, splitMedicineNames } from "@/components/MedicineChipsInput";
import { validatePatientInput } from "@/components/PatientForm";
import { validateImage, MAX_IMAGE_BYTES } from "@/components/ImageDropzone";

describe("medicine input helpers", () => {
  it("splits on newlines, commas and semicolons and trims", () => {
    expect(splitMedicineNames(" Aspirin,\nTylenol ; ; Coumadin ")).toEqual(["Aspirin", "Tylenol", "Coumadin"]);
  });
  it("skips case-insensitive duplicates", () => {
    expect(addUnique(["Aspirin"], ["aspirin", "Tylenol", "TYLENOL"])).toEqual(["Aspirin", "Tylenol"]);
  });
});

describe("validatePatientInput", () => {
  it.each([
    ["", "", "Name is required."],
    ["   ", "30", "Name is required."],
    ["Asha", "-1", "Age must be a whole number from 0 to 130."],
    ["Asha", "12.5", "Age must be a whole number from 0 to 130."],
    ["Asha", "200", "Age must be a whole number from 0 to 130."],
  ])("rejects name=%j age=%j", (name, age, msg) => {
    expect(validatePatientInput(name, age)).toBe(msg);
  });
  it("accepts a blank age and a valid one", () => {
    expect(validatePatientInput("Asha", "")).toBeNull();
    expect(validatePatientInput("Asha", "0")).toBeNull();
  });
});

describe("validateImage", () => {
  it("rejects non-images and oversized files", () => {
    expect(validateImage(new File(["x"], "a.pdf", { type: "application/pdf" }))).toMatch(/image file/);
    const big = new File(["x"], "a.png", { type: "image/png" });
    Object.defineProperty(big, "size", { value: MAX_IMAGE_BYTES + 1 });
    expect(validateImage(big)).toMatch(/10 MB/);
    expect(validateImage(new File(["x"], "a.png", { type: "image/png" }))).toBeNull();
  });
});
