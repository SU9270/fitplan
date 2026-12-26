import { MAX_RECORDING_SECONDS } from '@fitplan/validators';
import { memo, useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { LEVEL_MS } from '../assistant/voice-level';
import { tokens } from '../theme/tokens';

const BAR = 3;
/** From one bar to the next. */
const STEP = 6;
const LOWEST = BAR;
const HIGHEST = 28;
/** Over this width the oldest bars fade out. */
const FADE = 28;
/** New bars start this many steps outside the right edge, so none pops up inside when the phone is busy. */
const AHEAD = 2;
/** Below this it is background noise: a dot, not a bar. */
const HEARD = 0.1;

type Props = {
  /** One per `LEVEL_MS` since the recording started, 0 to 1. */
  levels: readonly number[];
  /** Still recording: the wave moves. Otherwise it stands still and turns gray. */
  live: boolean;
  /** For screen readers, which cannot see the wave. */
  label: string;
};

/**
 * The user's voice as a wave: a row of dots, and every sound comes in from the right as a bar as
 * high as it was loud. The strip moves at an even speed; new bars are added just outside the edge.
 */
export function VoiceWave({ levels, live, label }: Props) {
  const [width, setWidth] = useState(0);
  const [moved] = useState(() => new Animated.Value(0));

  const measured = width > 0;
  useEffect(() => {
    if (!live || !measured) return;
    const ticks = (MAX_RECORDING_SECONDS * 1000) / LEVEL_MS;
    const move = Animated.timing(moved, {
      toValue: -ticks * STEP,
      duration: ticks * LEVEL_MS,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    move.start();
    return () => move.stop();
  }, [live, measured, moved]);

  const across = Math.ceil(width / STEP) + AHEAD;
  const bars = [];
  for (let tick = levels.length - across; tick < levels.length; tick++) {
    // Before the recording started there are only dots.
    bars.push(<Bar key={tick} left={width + (tick + AHEAD) * STEP} level={levels[tick] ?? 0} live={live} />);
  }

  return (
    <View
      accessible
      accessibilityLabel={label}
      accessibilityLiveRegion="polite"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={styles.window}
    >
      {measured ? <Animated.View style={[styles.strip, { transform: [{ translateX: moved }] }]}>{bars}</Animated.View> : null}
      <Svg width={FADE} height={tokens.touchTarget} style={styles.fade}>
        <Defs>
          <LinearGradient id="voice-wave-fade" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={tokens.color.surface} stopOpacity={1} />
            <Stop offset="1" stopColor={tokens.color.surface} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width={FADE} height={tokens.touchTarget} fill="url(#voice-wave-fade)" />
      </Svg>
    </View>
  );
}

const Bar = memo(function Bar({ left, level, live }: { left: number; level: number; live: boolean }) {
  const heard = level >= HEARD;
  // Squared: the parts of a word differ little in dB, and bars of nearly one height look like a fence.
  const height = heard ? LOWEST + (HIGHEST - LOWEST) * level ** 2 : LOWEST;
  return <View style={[styles.bar, { left, height, marginTop: -height / 2 }, heard && live && styles.heard]} />;
});

const styles = StyleSheet.create({
  window: {
    flex: 1,
    height: tokens.touchTarget,
    overflow: 'hidden',
  },
  strip: {
    ...StyleSheet.absoluteFill,
  },
  fade: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  bar: {
    position: 'absolute',
    top: '50%',
    width: BAR,
    borderRadius: BAR / 2,
    backgroundColor: tokens.color.textTertiary,
  },
  heard: {
    backgroundColor: tokens.color.primary,
  },
});
