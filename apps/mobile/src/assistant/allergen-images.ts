import type { Allergen } from '@fitplan/validators';
import type { ImageSourcePropType } from 'react-native';

/**
 * One example food per allergen, large, on the paper color of the card (`tokens.color.paper`), so
 * no box shows around it. docs/food-library-images.md says how they are made.
 */
export const ALLERGEN_IMAGES: Readonly<Record<Allergen, ImageSourcePropType>> = {
  peanut: require('../../assets/allergens/peanut.png'),
  tree_nut: require('../../assets/allergens/tree_nut.png'),
  milk: require('../../assets/allergens/milk.png'),
  egg: require('../../assets/allergens/egg.png'),
  fish: require('../../assets/allergens/fish.png'),
  shellfish: require('../../assets/allergens/shellfish.png'),
  soy: require('../../assets/allergens/soy.png'),
  wheat: require('../../assets/allergens/wheat.png'),
  sesame: require('../../assets/allergens/sesame.png'),
};
