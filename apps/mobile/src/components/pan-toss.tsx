import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { EGG, HANDLE, pose, TOSS_MS, type Pose } from '../assistant/pan-toss';
import { tokens } from '../theme/tokens';

const WIDTH = 92;
const HEIGHT = 64;
/** Half the pan's box. The box is centred on the end of the handle, because a view turns around its middle. */
const REACH = { x: WIDTH - HANDLE.x, y: 20 };
/** Half the egg's box. */
const EGG_REACH = 16;

/** The animation runs in the phone's own drawing thread, which takes a list of points instead of a function. */
const POINTS = Array.from({ length: 61 }, (_, i) => i / 60);
const POSES = POINTS.map(pose);

type Props = {
  /** For screen readers, which cannot see the pan. */
  label: string;
};

/** Waiting for an answer: a frying pan tosses an egg, over and over. */
export function PanToss({ label }: Props) {
  const [at] = useState(() => new Animated.Value(0));
  const [style] = useState(() => {
    const along = (value: (pose: Pose) => number) => at.interpolate({ inputRange: POINTS, outputRange: POSES.map(value) });
    const turned = (value: (pose: Pose) => number) => at.interpolate({ inputRange: POINTS, outputRange: POSES.map((p) => `${value(p)}deg`) });
    return {
      pan: { transform: [{ rotate: turned((p) => p.pan) }] },
      egg: { transform: [{ translateX: along((p) => p.x) }, { translateY: along((p) => p.y) }, { rotate: turned((p) => p.egg) }] },
    };
  });

  useEffect(() => {
    const toss = Animated.loop(
      Animated.timing(at, { toValue: 1, duration: TOSS_MS, easing: Easing.linear, useNativeDriver: true, isInteraction: false }),
    );
    let gone = false;
    /** With 「减弱动态效果」 on, the pan stands still. */
    function play(still: boolean) {
      if (gone) return;
      toss.reset();
      if (!still) toss.start();
    }
    void AccessibilityInfo.isReduceMotionEnabled().then(play);
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', play);
    return () => {
      gone = true;
      subscription.remove();
      toss.stop();
    };
  }, [at]);

  return (
    <View accessible accessibilityLabel={label} accessibilityLiveRegion="polite" pointerEvents="none" style={styles.picture}>
      <Animated.View style={[styles.pan, style.pan]}>
        <Svg width={REACH.x * 2} height={REACH.y * 2} viewBox={`${HANDLE.x - REACH.x} ${HANDLE.y - REACH.y} ${REACH.x * 2} ${REACH.y * 2}`}>
          <Path d="M4 47H36" stroke={tokens.color.textTertiary} strokeWidth={5} strokeLinecap="round" />
          <Path d="M34 44H88L83 54Q82 57 78 57H44Q40 57 39 54Z" fill={tokens.color.borderStrong} />
          <Path d="M34 44H88" stroke={tokens.color.textTertiary} strokeWidth={3} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.egg, style.egg]}>
        <Svg width={EGG_REACH * 2} height={EGG_REACH * 2} viewBox={`${-EGG_REACH} ${-EGG_REACH} ${EGG_REACH * 2} ${EGG_REACH * 2}`}>
          <Path d="M-15 3Q-15 -2 -7 -2H7Q15 -2 15 3Q15 5 11 5H-11Q-15 5 -15 3Z" fill={tokens.color.text} />
          <Path d="M-7 -2A7 6.5 0 0 1 7 -2Z" fill={tokens.color.primary} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  picture: {
    width: WIDTH,
    height: HEIGHT,
  },
  pan: {
    position: 'absolute',
    left: HANDLE.x - REACH.x,
    top: HANDLE.y - REACH.y,
  },
  egg: {
    position: 'absolute',
    left: EGG.x - EGG_REACH,
    top: EGG.y - EGG_REACH,
  },
});
