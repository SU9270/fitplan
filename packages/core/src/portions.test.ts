import { describe, expect, it } from 'vitest';
import { defaultPortion } from './portions';

const named = (...labels: (string | null)[]) => labels.map((label) => ({ label }));

describe('defaultPortion', () => {
  it('is the first one', () => {
    expect(defaultPortion(named('1 large', '1 cup'))?.label).toBe('1 large');
    expect(defaultPortion(named(null))?.label).toBeNull();
    expect(defaultPortion([])).toBeUndefined();
  });

  it('is not a fluid ounce, which nobody drinks one of, unless there is nothing else', () => {
    expect(defaultPortion(named('1 fl oz', '1 can or bottle (12 fl oz)'))?.label).toBe('1 can or bottle (12 fl oz)');
    expect(defaultPortion(named('1 fl oz'))?.label).toBe('1 fl oz');
  });
});
