import { normalize, type Normalized } from "./engine";

/** Simulated OCR output (demo). A real build runs Tesseract on the server and returns per-line confidence. */
export const DEMO_OCR_LINES = [
  { text: "Tab. Coumadn 5 mg  1-0-0", ocrConfidence: 71 },
  { text: "Tab. Ecotrin 75 mg  0-1-0 after food", ocrConfidence: 88 },
  { text: "Tab. Glucophage 500 mg  1-0-1", ocrConfidence: 93 },
  { text: "Cap. Xyzrol 10 mg  0-0-1", ocrConfidence: 54 },
];

export const OCR_REVIEW_THRESHOLD = 75;

/** Pull a medicine name and strength out of a prescription line. */
export function parseLine(line: string): { name: string; strength: string } {
  const cleaned = line.replace(/^\s*(tab|cap|syp|inj)\.?\s+/i, "").trim();
  const m = cleaned.match(/^(.*?)\s+(\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu))\b/i);
  if (m) return { name: m[1].trim(), strength: m[2].replace(/\s+/g, " ") };
  return { name: cleaned.split(/\s{2,}|\s\d/)[0].trim(), strength: "" };
}

export type ReviewItem = {
  key: string;
  line: string;
  ocrConfidence: number;
  name: string;
  strength: string;
  match: Normalized;
  /** green = confirmed, amber = please verify, red = not recognised */
  status: "green" | "amber" | "red";
  verified: boolean;
};

export function toReviewItem(key: string, line: string, ocrConfidence: number, override?: { name: string; strength: string }): ReviewItem {
  const parsed = override ?? parseLine(line);
  const match = normalize(parsed.name);
  const status = match.confidence === "unknown" ? "red" : match.confidence === "fuzzy" || ocrConfidence < OCR_REVIEW_THRESHOLD ? "amber" : "green";
  return { key, line, ocrConfidence, name: parsed.name, strength: parsed.strength, match, status, verified: status === "green" };
}

/** The engine may run only when every amber item is verified. Red items are allowed but become "not assessed". */
export function canConfirm(items: ReviewItem[]) {
  return items.length > 0 && items.every((i) => i.status !== "amber" || i.verified);
}
