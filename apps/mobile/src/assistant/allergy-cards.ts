import { ALLERGENS, type Allergen } from '@fitplan/validators';

/** The user goes through the allergens one card at a time. `index` past the last card = done. */
export type AllergyCards = { index: number; allergens: readonly Allergen[] };

/** Null = never answered: start at the first card. An earlier answer goes straight to the result. */
export const cardsFrom = (allergens: readonly Allergen[] | null): AllergyCards =>
  allergens === null ? { index: 0, allergens: [] } : { index: ALLERGENS.length, allergens };

/** The food on the top card; null after the last one. */
export const current = ({ index }: AllergyCards): Allergen | null => ALLERGENS[index] ?? null;

/** The answers to the cards before `index`; answers to later cards do not count (yet). */
const before = ({ allergens }: AllergyCards, index: number) => allergens.filter((a) => ALLERGENS.indexOf(a) < index);

export function answer(cards: AllergyCards, eats: boolean): AllergyCards {
  const food = current(cards);
  if (food === null) return cards;
  const earlier = before(cards, cards.index);
  return { index: cards.index + 1, allergens: eats ? earlier : [...earlier, food] };
}

export const previous = (cards: AllergyCards): AllergyCards => (cards.index === 0 ? cards : { ...cards, index: cards.index - 1 });

/** "I can eat the rest": this card and all later ones. */
export const eatsTheRest = (cards: AllergyCards): AllergyCards => cardsFrom(before(cards, cards.index));

/** Share of the screen's width a card must be moved to count as an answer. */
const FAR = 0.28;
/** A flick counts sooner: speed in points per millisecond, and the least distance in points. */
const FAST = 0.5;
const FLICK = 40;

/** What letting go of a card means; null = it goes back to its place. */
export function swipe({ dx, vx }: { dx: number; vx: number }, width: number): 'avoid' | 'eat' | null {
  const direction = Math.sign(dx);
  const thrownBack = vx * direction < -FAST;
  const flicked = vx * direction > FAST && Math.abs(dx) > FLICK;
  if (thrownBack || !(flicked || Math.abs(dx) > width * FAR)) return null;
  return direction < 0 ? 'avoid' : 'eat';
}
