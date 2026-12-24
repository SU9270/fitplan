import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { isAsking } from '../../assistant/chat';
import { ASSISTANT_CONSENT_TEXTS } from '../../assistant/requests';
import { useAssistant } from '../../assistant/use-assistant';
import { ChatExchange } from '../../components/chat-exchange';
import { ChatInput } from '../../components/chat-input';
import { ConsentPage } from '../../components/consent-page';
import { Kicker, Title } from '../../components/display';
import { FaqList } from '../../components/faq-list';
import { ErrorText, PrimaryButton, SoftButton, TextButton } from '../../components/form';
import { RestrictionsForm } from '../../components/restrictions-form';
import { Screen } from '../../components/screen';
import { kicker, useLocale } from '../../i18n';
import { failureText } from '../../lib/request';
import { tokens } from '../../theme/tokens';

/**
 * Assistant tab: what to eat (an AI suggests, our food database does the numbers) and how to use
 * the app. The first time it asks for consent and for allergies; without them the common
 * questions are still there.
 */
export default function Assistant() {
  const { t } = useLocale();
  const { status, loadFailure, load, agree, agreeing, consentFailure, exchanges, ask, cancel, clear, restrictionsSaved } = useAssistant();
  /** 「暂时不用」 was tapped: show the common questions instead of asking again. */
  const [later, setLater] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const offered = status !== null && status.available && !status.helpOnly;
  const ready = offered && status.consented && status.restrictions !== null;

  if (offered && !later && !status.consented) {
    return (
      <ConsentPage
        inTabs
        title="assistant.consent.title"
        texts={ASSISTANT_CONSENT_TEXTS}
        off="assistant.consent.off"
        busy={agreeing}
        failure={consentFailure}
        onAgree={agree}
        onDecline={() => setLater(true)}
      />
    );
  }
  if (offered && !later && status.restrictions === null) {
    return (
      <Screen inTabs fill>
        <RestrictionsForm initial={null} onSaved={restrictionsSaved} onLater={() => setLater(true)} />
      </Screen>
    );
  }

  const waiting = isAsking(exchanges);

  function footer() {
    if (status === null) {
      return loadFailure ? (
        <>
          <ErrorText message={failureText(loadFailure, t)} />
          <SoftButton title={t('gate.error.retry')} onPress={() => void load()} />
        </>
      ) : null;
    }
    if (!status.available) return <Text style={styles.muted}>{t('assistant.unavailable')}</Text>;
    if (status.helpOnly) return <Text style={styles.muted}>{t('assistant.helpOnly')}</Text>;
    if (!ready) return <PrimaryButton title={t('assistant.start')} onPress={() => setLater(false)} />;
    if (status.remaining === 0) return <Text style={styles.muted}>{t('assistant.usedUp')}</Text>;
    return (
      <View style={styles.input}>
        <ChatInput waiting={waiting} onSend={(question) => void ask(question)} />
        <Text style={styles.disclaimer}>{t('assistant.disclaimer')}</Text>
      </View>
    );
  }

  return (
    <Screen inTabs scrollRef={scroll} footer={footer()}>
      <View style={styles.heading}>
        <View style={styles.titles}>
          <Kicker>{kicker('assistant.title')}</Kicker>
          <Title numberOfLines={1}>{t('assistant.title')}</Title>
        </View>
        {exchanges.length > 0 ? <TextButton title={t('assistant.new')} onPress={clear} /> : null}
      </View>

      {exchanges.length > 0 ? (
        exchanges.map((exchange, index) => (
          <View
            key={exchange.id}
            // The newest question goes to the top of the screen, when it is asked and when the answer makes it longer.
            onLayout={
              index === exchanges.length - 1
                ? (e) => scroll.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: true })
                : undefined
            }
          >
            <ChatExchange
              exchange={exchange}
              onCancel={cancel}
              onRetry={waiting || !ready ? undefined : () => void ask(exchange.question, exchange.id)}
            />
          </View>
        ))
      ) : status === null && loadFailure === null ? (
        <ActivityIndicator color={tokens.color.primary} accessibilityLabel={t('gate.loading')} />
      ) : (
        <>
          {ready && status.remaining > 0 ? (
            <PrimaryButton title={t('assistant.whatToEat')} onPress={() => void ask(t('assistant.whatToEat'))} />
          ) : null}
          <FaqList />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: tokens.space.md,
  },
  titles: {
    flex: 1,
    gap: tokens.hairline,
  },
  input: {
    gap: tokens.space.sm,
  },
  disclaimer: {
    color: tokens.color.textTertiary,
    fontSize: tokens.fontSize.caption,
    textAlign: 'center',
  },
  muted: {
    color: tokens.color.textSecondary,
    fontSize: tokens.fontSize.label,
  },
});
