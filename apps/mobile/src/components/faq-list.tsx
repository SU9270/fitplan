import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FAQ, FIRST_FAQ } from '../assistant/faq';
import { openPage, PAGE_LINKS } from '../assistant/pages';
import { useLocale } from '../i18n';
import { tokens } from '../theme/tokens';
import { Card } from './card';
import { SoftButton, TextButton } from './form';

type Id = (typeof FAQ)[number]['id'];

/**
 * Common questions with written answers: no AI, works offline. Folded into one row, unless
 * `startOpen`: where nothing can be asked, the questions are all the page has.
 */
export function FaqList({ startOpen }: { startOpen: boolean }) {
  const { t } = useLocale();
  /** Null until tapped, so the row still follows `startOpen` while the page finds out what is possible. */
  const [tapped, setTapped] = useState<boolean | null>(null);
  const open = tapped ?? startOpen;
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setTapped(!open)}
        style={({ pressed }) => [styles.toggle, pressed && styles.pressed]}
      >
        <Text style={styles.toggleText}>{t('assistant.faq.title')}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={tokens.fontSize.body} color={tokens.color.textSecondary} />
      </Pressable>
      {open ? <Questions /> : null}
    </Card>
  );
}

/** One answer is open at a time. */
function Questions() {
  const { t } = useLocale();
  const [open, setOpen] = useState<Id | null>(null);
  const [all, setAll] = useState(false);
  return (
    <>
      {FAQ.slice(0, all ? undefined : FIRST_FAQ).map(({ id, page }) => (
        <View key={id} style={styles.item}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: open === id }}
            onPress={() => setOpen(open === id ? null : id)}
            style={({ pressed }) => [styles.question, pressed && styles.pressed]}
          >
            <Text style={styles.questionText}>{t(`assistant.faq.${id}.q`)}</Text>
            <Ionicons
              name={open === id ? 'chevron-up' : 'chevron-down'}
              size={tokens.fontSize.body}
              color={tokens.color.textSecondary}
            />
          </Pressable>
          {open === id ? (
            <View style={styles.answer}>
              <Text style={styles.answerText}>{t(`assistant.faq.${id}.a`)}</Text>
              <SoftButton title={t(PAGE_LINKS[page].label)} onPress={() => openPage(page)} />
            </View>
          ) : null}
        </View>
      ))}
      {all ? null : <TextButton title={t('assistant.faq.more')} onPress={() => setAll(true)} />}
    </>
  );
}

const styles = StyleSheet.create({
  toggle: {
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.md,
    // The chevron lines up with those of the questions below.
    paddingHorizontal: tokens.card.tilePaddingX,
  },
  toggleText: {
    flex: 1,
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
    fontWeight: tokens.fontWeight.semibold,
  },
  item: {
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.color.surface,
  },
  question: {
    minHeight: tokens.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.space.md,
    paddingHorizontal: tokens.card.tilePaddingX,
    paddingVertical: tokens.card.tilePaddingY,
  },
  pressed: {
    opacity: 0.6,
  },
  questionText: {
    flex: 1,
    color: tokens.color.text,
    fontSize: tokens.fontSize.body,
    fontWeight: tokens.fontWeight.medium,
  },
  answer: {
    gap: tokens.space.md,
    paddingHorizontal: tokens.card.tilePaddingX,
    paddingBottom: tokens.card.tilePaddingY,
  },
  answerText: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label + 1,
    lineHeight: (tokens.fontSize.label + 1) * 1.5,
  },
});
