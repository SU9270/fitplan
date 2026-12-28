import { Image, StyleSheet, View } from 'react-native';
import { tokens } from '../theme/tokens';

/**
 * A boiled egg from the food library that sits on the top edge of its parent, near the right end:
 * on the email field of the sign-in form and on the member card. Decoration only, it never moves,
 * and taps go through to what is under it. The parent must have no padding: `bottom: '100%'` is
 * measured inside it.
 */
export function Egg() {
  return (
    <View pointerEvents="none" style={styles.place}>
      <Image source={require('../../assets/egg.png')} style={styles.egg} />
    </View>
  );
}

/** The picture has a margin of 4 for the egg's shadow; the egg itself is 54 wide. */
const EGG = { width: 62, height: 52, margin: 4 };
/** How far the egg reaches over the edge, so that it sits on it instead of floating. */
const EGG_SINKS = 5;

const styles = StyleSheet.create({
  place: {
    position: 'absolute',
    right: tokens.space.lg,
    bottom: '100%',
  },
  egg: {
    width: EGG.width,
    height: EGG.height,
    marginBottom: -(EGG_SINKS + EGG.margin),
  },
});
