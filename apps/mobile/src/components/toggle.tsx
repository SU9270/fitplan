import { useEffect, useRef } from 'react';
import { Animated, Pressable, StyleSheet } from 'react-native';
import { tokens } from '../theme/tokens';

type Props = {
  /** Read out by screen readers; the caller shows it beside the switch. */
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
};

/**
 * On / off switch: a dark knob on paper white when on. Drawn here because the phone's own switch
 * keeps a white knob on current iOS whatever `thumbColor` says, which cannot be seen on paper white.
 * It moves only when `on` changes, so one that asks for consent first stays off until that is given.
 */
export function Toggle({ label, on, onChange }: Props) {
  const place = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(place, { toValue: on ? 1 : 0, duration: SLIDE_MS, useNativeDriver: true }).start();
  }, [on, place]);

  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      hitSlop={(tokens.touchTarget - TRACK.height) / 2}
      onPress={() => onChange(!on)}
      style={[styles.track, on && styles.trackOn]}
    >
      <Animated.View
        style={[
          styles.knob,
          on && styles.knobOn,
          { transform: [{ translateX: place.interpolate({ inputRange: [0, 1], outputRange: [0, TRAVEL] }) }] },
        ]}
      />
    </Pressable>
  );
}

const SLIDE_MS = 160;
const TRACK = { width: 48, height: 28, border: 1 };
const KNOB = 20;
/** The same space around the knob at both ends. */
const INSET = (TRACK.height - KNOB) / 2;
const TRAVEL = TRACK.width - KNOB - 2 * INSET;

const styles = StyleSheet.create({
  track: {
    width: TRACK.width,
    height: TRACK.height,
    padding: INSET - TRACK.border,
    borderRadius: TRACK.height / 2,
    borderWidth: TRACK.border,
    borderColor: tokens.color.borderStrong,
    backgroundColor: tokens.color.field,
  },
  trackOn: {
    borderColor: tokens.color.paper,
    backgroundColor: tokens.color.paper,
  },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: tokens.color.textTertiary,
  },
  knobOn: {
    backgroundColor: tokens.color.onPaper,
  },
});
