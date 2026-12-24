// What a food contains: the `contains` column of data/usda-zh.csv and data/cn-foods.csv, and of
// `foods`. The import scripts run on plain Node, which cannot load @fitplan/validators, so the
// labels a user can choose are listed here too; test/contains.test.ts keeps the lists the same.

/** The nine major allergens of US law; shellfish includes molluscs (stricter than the FDA's list). */
export const ALLERGENS = ['peanut', 'tree_nut', 'milk', 'egg', 'fish', 'shellfish', 'soy', 'wheat', 'sesame'] as const;
/** Meats some users never eat. */
export const AVOID_MEATS = ['pork', 'beef'] as const;

export type Allergen = (typeof ALLERGENS)[number];
export type AvoidMeat = (typeof AVOID_MEATS)[number];
/** `unsure`: other allergens may be in it. `none`: certainly none of the others. */
export type ContainsLabel = Allergen | AvoidMeat | 'unsure' | 'none';

const LABELS = new Set<string>([...ALLERGENS, ...AVOID_MEATS, 'unsure', 'none']);
export const CONTAINS_SEPARATOR = '|';

/** "wheat|unsure" → ['wheat', 'unsure']. Throws on a blank, an unknown label or a contradiction. */
export function parseContains(text: string, where: string): ContainsLabel[] {
  if (text.trim() === '') throw new Error(`${where}: contains is blank (write "none" or "unsure")`);
  const labels = text.split(CONTAINS_SEPARATOR).map((label) => label.trim());
  for (const label of labels) if (!LABELS.has(label)) throw new Error(`${where}: unknown label "${label}" in contains`);
  if (new Set(labels).size !== labels.length) throw new Error(`${where}: a label in contains is there twice`);
  if (labels.includes('none') && labels.length > 1) throw new Error(`${where}: "none" stands alone in contains`);
  return labels as ContainsLabel[];
}
