import { portionZh } from './portion-zh';

describe('portionZh', () => {
  it.each([
    // volume and weight
    ['1 cup', '1 杯'],
    ['0.5 cup', '0.5 杯'],
    ['2 tbsp', '2 汤匙'],
    ['1 tablespoon', '1 汤匙'],
    ['1 tsp', '1 茶匙'],
    ['3 oz', '3 盎司'],
    ['1 fl oz', '1 液量盎司'],
    // how it is cut
    ['1 cup, sliced', '1 杯切片'],
    ['1 cup slices', '1 杯切片'],
    ['1 cup, chopped or diced', '1 杯切碎或切丁'],
    ['1 cup spaghetti not packed', '1 杯细长面，不压实'],
    ['1 cup (not packed)', '1 杯，不压实'],
    // size, with or without a counting word
    ['1 large', '1 个大的'],
    ['1 medium', '1 个中等的'],
    ['1 extra small (less than 6" long)', '1 个特小的'],
    ['4 large', '4 个大的'],
    ['1 potato large', '1 个大的'],
    ['1 large whole (3" dia)', '1 个大的'],
    ['1 slice, thin', '1 片薄的'],
    ['1 mini bagel (2-1/2" dia)', '1 个迷你的'],
    // measurements go: the grams stand next to the name
    ['1 ear small (5-1/2" to 6-1/2" long)', '1 根小的'],
    ['1 ear, medium (6-3/4" to 7-1/2" long) yields', '1 根中等的'],
    ['1 cup 1/2" pieces', '1 杯'],
    ['1 large (7-1/4" to 8-/1/2" long)', '1 个大的'],
    ['1 serving 9 servings per 24 oz package', '1 份'],
    ['1 NLEA serving', '1 份'],
    ['1 piece, cooked, excluding refuse (yield from 1 lb raw meat with refuse)', '1 块'],
    ['0.5 breast, bone and skin removed', '0.5 块去骨去皮的'],
    ['1 tortilla', '1 张'],
    ['1 avocado, NS as to Florida or California', '1 个'],
    ['0.5 duck', '0.5 只'],
    ['2 cakes', '2 块'],
    ['1 egg', '1 个'],
    ['1 gourd', '1 根'],
    ['1 radish (7" long)', '1 根'],
    ['10 raspberries', '10 颗'],
    ['1 kernel', '1 颗'],
    ['1 sprout', '1 颗'],
    ['10 pea pods', '10 根'],
    ['1 slice, regular', '1 片普通大小的'],
    ['1 slice, snack-size', '1 片很小的'],
    ['1 wedge or slice (1/8 of one 2-1/8" dia lemon)', '1 片'],
    ['1 cup chopped or dice', '1 杯切碎或切丁'],
    ['1 serving child 12 fl oz', '1 份儿童的'],
    ['1 cup sections, with juice', '1 杯分瓣带汁'],
    ['1 tsp or 1 packet', '1 茶匙'],
    ['1 bottle bottle 16 fl oz', '1 瓶'],
    ['1 can can 12 fl oz', '1 罐'],
    // the leading number is a size here, not a count
    ['6 inch sub', '1 个（6 英寸）'],
  ])('%s → %s', (label, zh) => {
    expect(portionZh(label)).toBe(zh);
  });

  it('counts the quantity in', () => {
    expect(portionZh('1 cup', 1.5)).toBe('1.5 杯');
    expect(portionZh('0.5 cup', 3)).toBe('1.5 杯');
    expect(portionZh('10 grapes', 2)).toBe('20 颗');
    expect(portionZh('0.33 cup', 2)).toBe('0.66 杯');
    expect(portionZh('6 inch sub', 2)).toBe('2 个（6 英寸）');
  });

  it('gives up on a word it does not know, instead of dropping it', () => {
    expect(portionZh('1 cup, spiralized')).toBeNull();
    expect(portionZh('1 can Campbell')).toBeNull();
  });

  it("leaves a user's own wording alone", () => {
    expect(portionZh('1 碗')).toBeNull();
    expect(portionZh('一碗')).toBeNull();
    expect(portionZh('')).toBeNull();
  });
});
