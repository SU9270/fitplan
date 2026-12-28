import Ionicons from '@expo/vector-icons/Ionicons';
import { ALLERGENS, type Allergen } from '@fitplan/validators';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { ALLERGEN_IMAGES } from '../assistant/allergen-images';
import { swipe } from '../assistant/allergy-cards';
import { useLocale } from '../i18n';
import { headline, oneLine, tokens } from '../theme/tokens';
import { Title, type } from './display';

type Props = {
  /** Which card is on top. */
  index: number;
  onAnswer: (eats: boolean) => void;
};

/** How long a card takes to leave the screen, in milliseconds. */
const LEAVE_MS = 220;
/** A second tap this soon after an answer is a double tap, not an answer to the next card. */
const DOUBLE_TAP_MS = 250;
/** How far a card is turned when it leaves. */
const TURN = '20deg';
/** From this distance a stamp starts to show; by the second one it is solid. */
const STAMP = [16, 90] as const;
/** Cards that peek out under the top one. */
const BELOW = 2;
/** How much smaller, lower and darker each card is than the one above it. */
const STEP = { scale: 0.06, y: 11, shade: 0.22 } as const;

/**
 * One food per card: thrown to the left = "cannot eat", to the right = "can eat". The two buttons
 * do the same, for screen readers and for anyone who does not want to swipe.
 */
export function AllergyDeck({ index, onAnswer }: Props) {
  const { t } = useLocale();
  const { width } = useWindowDimensions();
  const away = width * 1.2;
  /**
   * How far each card has been moved to the side: 0 = in its place, ±away = off the screen. A
   * card's depth follows from the cards above it, so nothing jumps when the next one takes over.
   */
  const [moved] = useState(() => ALLERGENS.map(() => new Animated.Value(0)));
  const answeredAt = useRef(0);
  const still = useRef(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => (still.current = on));
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => (still.current = on));
    return () => subscription.remove();
  }, []);

  const label = (card: number) =>
    t('restrictions.card', { food: t(`restrictions.allergen.${ALLERGENS[card]!}`), step: card + 1, total: ALLERGENS.length });

  // After 「上一个」 the card comes back from the side it left on.
  const shown = useRef(index);
  useEffect(() => {
    if (shown.current === index) return;
    shown.current = index;
    settle(index);
    // The buttons keep their names, so say which food they are about now.
    AccessibilityInfo.announceForAccessibility(label(index));
  });

  function settle(card: number) {
    if (still.current) moved[card]!.setValue(0);
    else Animated.spring(moved[card]!, { toValue: 0, speed: 20, bounciness: 4, useNativeDriver: true }).start();
  }

  function leave(eats: boolean) {
    answeredAt.current = Date.now();
    Animated.timing(moved[index]!, {
      toValue: eats ? away : -away,
      duration: still.current ? 0 : LEAVE_MS,
      easing: Easing.in(Easing.quad),
      useNativeDriver: true,
    }).start();
    // Now, not after the animation: whatever is tapped next has to know this answer.
    onAnswer(eats);
  }

  function tap(eats: boolean) {
    if (Date.now() - answeredAt.current > DOUBLE_TAP_MS) leave(eats);
  }

  const pan = PanResponder.create({
    // Only sideways, so the page can still be scrolled.
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => moved[index]!.setValue(g.dx),
    onPanResponderRelease: (_, g) => {
      const answer = swipe(g, width);
      if (answer === null) settle(index);
      else leave(answer === 'eat');
    },
    onPanResponderTerminate: () => settle(index),
  });

  /** How many of the two cards above this one are still in their place, from 0 to 2. */
  function depth(card: number) {
    const inPlace = (above: number) =>
      moved[above]?.interpolate({ inputRange: [-away, 0, away], outputRange: [0, 1, 0], extrapolate: 'clamp' }) ?? 0;
    return Animated.add(inPlace(card - 1), inPlace(card - 2));
  }

  // The card that is leaving, the top one and those below it, drawn from the bottom up.
  const cards = ALLERGENS.map((food, card) => ({ food, card })).slice(Math.max(0, index - 1), index + BELOW + 1);

  return (
    <>
      <View style={styles.deck}>
        {cards.reverse().map(({ food, card }) => {
          const top = card === index;
          const x = moved[card]!;
          const down = depth(card);
          return (
            <Animated.View
              key={food}
              accessible={top}
              accessibilityLabel={top ? label(card) : undefined}
              accessibilityElementsHidden={!top}
              importantForAccessibility={top ? 'yes' : 'no-hide-descendants'}
              pointerEvents={top ? 'auto' : 'none'}
              style={[
                styles.card,
                {
                  transform: [
                    { translateX: x },
                    { rotate: x.interpolate({ inputRange: [-away, away], outputRange: [`-${TURN}`, TURN] }) },
                    { translateY: Animated.multiply(down, STEP.y) },
                    { scale: down.interpolate({ inputRange: [0, 1], outputRange: [1, 1 - STEP.scale] }) },
                  ],
                },
              ]}
              {...(top ? pan.panHandlers : null)}
            >
              <CardFace food={food} number={card + 1} />
              <Animated.View style={[styles.shade, { opacity: Animated.multiply(down, STEP.shade) }]} />
              <Stamp
                text={t('restrictions.cannot')}
                style={styles.stampAvoid}
                textStyle={styles.stampAvoidText}
                opacity={x.interpolate({ inputRange: [-STAMP[1], -STAMP[0]], outputRange: [1, 0], extrapolate: 'clamp' })}
              />
              <Stamp
                text={t('restrictions.can')}
                style={styles.stampEat}
                textStyle={styles.stampEatText}
                opacity={x.interpolate({ inputRange: [...STAMP], outputRange: [0, 1], extrapolate: 'clamp' })}
              />
            </Animated.View>
          );
        })}
      </View>
      <View style={styles.answers}>
        <Answer icon="close" title={t('restrictions.cannot')} onPress={() => tap(false)} />
        <Answer icon="checkmark" title={t('restrictions.can')} onPress={() => tap(true)} />
      </View>
    </>
  );
}

function CardFace({ food, number }: { food: Allergen; number: number }) {
  const { t } = useLocale();
  return (
    <>
      <Text style={[type.num, styles.number]}>{`${number} / ${ALLERGENS.length}`}</Text>
      <Image source={ALLERGEN_IMAGES[food]} style={styles.picture} resizeMode="contain" />
      <View style={styles.name}>
        <Title size="poster" color={tokens.color.onPaper} numberOfLines={1}>
          {t(`restrictions.allergen.${food}`)}
        </Title>
      </View>
    </>
  );
}

type StampProps = { text: string; opacity: Animated.AnimatedInterpolation<number>; style: object; textStyle: object };

/** Shows which answer letting go would give. */
function Stamp({ text, opacity, style, textStyle }: StampProps) {
  return (
    <Animated.View style={[styles.stamp, style, { opacity }]}>
      <Text style={[styles.stampText, textStyle]}>{text}</Text>
    </Animated.View>
  );
}

/** Both answers look the same on purpose: neither is the "right" one to tap. */
function Answer({ icon, title, onPress }: { icon: 'close' | 'checkmark'; title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.answer, pressed && styles.answerPressed]}
    >
      <Ionicons name={icon} size={tokens.fontSize.title} color={tokens.color.text} />
      <Text style={styles.answerText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  deck: {
    flexGrow: 1,
    minHeight: 300,
    // Room for the edges of the two cards below.
    marginBottom: STEP.y * BELOW,
  },
  card: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    // Smaller cards keep their lower edge, so it shows under the one above.
    transformOrigin: 'bottom',
    alignItems: 'center',
    justifyContent: 'center',
    padding: tokens.space.xl,
    borderRadius: tokens.radius.lg,
    backgroundColor: tokens.color.paper,
    overflow: 'hidden',
  },
  shade: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: tokens.color.background,
  },
  number: {
    position: 'absolute',
    top: tokens.space.lg,
    left: tokens.space.xl,
    color: tokens.color.onPaperSecondary,
    ...oneLine(tokens.fontSize.subtitle),
  },
  picture: {
    flexShrink: 1,
    width: '86%',
    maxHeight: 300,
    aspectRatio: 1,
  },
  name: {
    flexDirection: 'row',
    justifyContent: 'center',
  },
  stamp: {
    position: 'absolute',
    top: tokens.space.xxl * 2,
    paddingHorizontal: tokens.space.lg,
    paddingVertical: tokens.space.xs,
    borderRadius: tokens.radius.md,
  },
  stampAvoid: {
    right: tokens.space.xl,
    backgroundColor: tokens.color.primary,
    transform: [{ rotate: '10deg' }],
  },
  stampEat: {
    left: tokens.space.xl,
    backgroundColor: tokens.color.onPaper,
    transform: [{ rotate: '-10deg' }],
  },
  stampText: {
    ...headline(tokens.fontSize.display),
    fontWeight: tokens.fontWeight.heavy,
  },
  stampAvoidText: {
    color: tokens.color.onPrimary,
  },
  stampEatText: {
    color: tokens.color.paper,
  },
  answers: {
    flexDirection: 'row',
    gap: tokens.space.sm,
  },
  answer: {
    flex: 1,
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: tokens.space.sm,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.surface,
  },
  answerPressed: {
    backgroundColor: tokens.color.surfaceRaised,
  },
  answerText: {
    color: tokens.color.text,
    ...oneLine(tokens.fontSize.subtitle),
    fontWeight: tokens.fontWeight.bold,
  },
});
