import { ALLERGENS } from '@fitplan/validators';
import { answer, cardsFrom, current, eatsTheRest, previous, swipe } from './allergy-cards';

const start = cardsFrom(null);

describe('allergy cards', () => {
  it('starts with the first food, or with the result when the user answered before', () => {
    expect(current(start)).toBe('peanut');
    expect(current(cardsFrom(['fish']))).toBeNull();
    expect(cardsFrom(['fish']).allergens).toEqual(['fish']);
  });

  it('asks about every allergen once, in order, and keeps only what the user cannot eat', () => {
    let cards = start;
    const asked = [];
    for (let food = current(cards); food !== null; food = current(cards)) {
      asked.push(food);
      cards = answer(cards, food !== 'tree_nut' && food !== 'sesame');
    }
    expect(asked).toEqual([...ALLERGENS]);
    expect(cards.allergens).toEqual(['tree_nut', 'sesame']);
  });

  it('ignores an answer after the last card', () => {
    const done = cardsFrom(['fish']);
    expect(answer(done, false)).toEqual(done);
  });

  it('goes back one card, and the new answer replaces the old one', () => {
    const wrong = answer(start, false);
    expect(wrong.allergens).toEqual(['peanut']);
    const back = previous(wrong);
    expect(current(back)).toBe('peanut');
    expect(answer(back, true).allergens).toEqual([]);
    expect(answer(back, false).allergens).toEqual(['peanut']);
    expect(previous(start)).toEqual(start);
  });

  it('eats the rest: ends here, keeps the earlier answers, drops this card and later ones', () => {
    const twoIn = answer(answer(start, false), false);
    expect(eatsTheRest(twoIn)).toEqual(cardsFrom(['peanut', 'tree_nut']));
    expect(eatsTheRest(previous(twoIn))).toEqual(cardsFrom(['peanut']));
    expect(eatsTheRest(start)).toEqual(cardsFrom([]));
  });
});

describe('swipe', () => {
  const width = 400;

  it('left is cannot eat, right is can eat', () => {
    expect(swipe({ dx: -140, vx: 0 }, width)).toBe('avoid');
    expect(swipe({ dx: 140, vx: 0 }, width)).toBe('eat');
  });

  it('needs a real distance, or a flick that goes on in the same direction', () => {
    expect(swipe({ dx: 60, vx: 0.1 }, width)).toBeNull();
    expect(swipe({ dx: 60, vx: 0.9 }, width)).toBe('eat');
    expect(swipe({ dx: -60, vx: -0.9 }, width)).toBe('avoid');
    expect(swipe({ dx: 20, vx: 2 }, width)).toBeNull();
  });

  it('does not count a card that is being thrown back', () => {
    expect(swipe({ dx: 140, vx: -0.9 }, width)).toBeNull();
    expect(swipe({ dx: -60, vx: 0.9 }, width)).toBeNull();
  });
});
