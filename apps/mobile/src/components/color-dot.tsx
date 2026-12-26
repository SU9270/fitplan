import { StyleSheet, View } from 'react-native';

type Props = {
  color: string;
};

/**
 * The small round mark before a name: which macro, plate cell or feedback tone it belongs to.
 * Round like the ends of the rings and progress bars; every page uses this one.
 */
export function ColorDot({ color }: Props) {
  return <View style={[styles.dot, { backgroundColor: color }]} />;
}

const SIZE = 8;

const styles = StyleSheet.create({
  dot: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
  },
});
