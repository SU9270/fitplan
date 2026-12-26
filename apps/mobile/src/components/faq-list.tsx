import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FAQ, FIRST_FAQ } from '../assistant/faq';
import { openPage, PAGE_LINKS } from '../assistant/pages';
import { useLocale } from '../i18n';
import { tokens } from '../theme/tokens';
import { Card, CardHeader } from './card';
import { SoftButton, TextButton } from './form';

type Id = (typeof FAQ)[number]['id'];

/** Common questions with written answers: no AI, works offline. One answer is open at a time. */
export function FaqList() {
  const { t } = useLocale();
  const [open, setOpen] = useState<Id | null>(null);
  const [all, setAll] = useState(false);
  return (
    <Card>
      <CardHeader label={t('assistant.faq.title')} />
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
    </Card>
  );
}

const styles = StyleSheet.create({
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
