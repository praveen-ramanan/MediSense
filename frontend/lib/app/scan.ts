import type { MedicineMatch, ScanItem } from "./types";

export type ReviewItem = {
  key: string;
  line: string;
  ocrConfidence: number | null;
  name: string;
  strength: string;
  generic: string;
  suggestion: string | null;
  confidence: MedicineMatch["confidence"];
  /** green = known, amber = please verify, red = not recognised, checking = asking the server */
  status: "green" | "amber" | "red" | "checking";
  verified: boolean;
};

export function fromScan(item: ScanItem, index: number): ReviewItem {
  return { ...item, key: `s${index}`, verified: item.status === "green" };
}

export function emptyItem(key: string, name = ""): ReviewItem {
  return { key, line: "", ocrConfidence: null, name, strength: "", generic: "", suggestion: null, confidence: "unknown", status: name ? "checking" : "red", verified: false };
}

/** A name was edited: drop the old match at once, so it can never be confirmed for the new name. */
export function renamed(item: ReviewItem, name: string): ReviewItem {
  return { ...item, name, generic: "", suggestion: null, status: name.trim() ? "checking" : "red", verified: false };
}

/** The server's answer for a name the user typed. A typed exact name needs no extra tick. */
export function withMatch(item: ReviewItem, match: MedicineMatch): ReviewItem {
  if (match.inputName !== item.name.trim()) return item; // they kept typing; this answer is old
  const status = match.confidence === "exact" ? "green" : match.confidence === "fuzzy" ? "amber" : "red";
  return {
    ...item,
    generic: match.confidence === "unknown" ? "" : match.genericName,
    suggestion: match.suggestion,
    confidence: match.confidence,
    status,
    verified: status === "green",
  };
}

export function canConfirm(items: ReviewItem[]) {
  return items.length > 0 && items.every((i) => i.name.trim() !== "" && i.status !== "checking" && (i.status !== "amber" || i.verified));
}

/** What the server needs: the generic the user saw and agreed to, or "" for an unknown medicine. */
export function toConfirmBody(items: ReviewItem[]) {
  return items.map((i) => ({ name: i.name.trim(), strength: i.strength.trim(), confirmedGeneric: i.verified ? i.generic : "" }));
}
