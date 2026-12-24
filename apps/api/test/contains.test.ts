import { ALLERGENS, AVOID_MEATS } from '@fitplan/validators';
import { describe, expect, it } from 'vitest';
import * as contains from '../src/foods/contains';

describe('labels of what a food contains', () => {
  it('are the restrictions a user can choose (scripts cannot import the validators)', () => {
    expect([...contains.ALLERGENS]).toEqual([...ALLERGENS]);
    expect([...contains.AVOID_MEATS]).toEqual([...AVOID_MEATS]);
  });
});
