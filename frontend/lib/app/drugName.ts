/** Our data uses US ingredient names. These are the ones printed differently on Indian packs. */
const INDIAN_NAME: Record<string, string> = {
  acetaminophen: "paracetamol",
  albuterol: "salbutamol",
  levalbuterol: "levosalbutamol",
  rifampin: "rifampicin",
  glyburide: "glibenclamide",
  cephalexin: "cefalexin",
  cyclosporine: "ciclosporin",
  meperidine: "pethidine",
  epinephrine: "adrenaline",
};

/** "acetaminophen + ibuprofen" -> "paracetamol (acetaminophen) + ibuprofen" */
export function drugName(generic: string) {
  return generic
    .split(" + ")
    .map((g) => (INDIAN_NAME[g] ? `${INDIAN_NAME[g]} (${g})` : g))
    .join(" + ");
}
