import { useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import { isAsking } from '../../assistant/chat';
import { ASSISTANT_CONSENT_TEXTS } from '../../assistant/requests';
import { useAssistant } from '../../assistant/use-assistant';
import { ChatExchange } from '../../components/chat-exchange';
import { ChatInput } from '../../components/chat-input';
import { ChatStart } from '../../components/chat-start';
import { ConsentPage } from '../../components/consent-page';
import { Kicker, Title } from '../../components/display';
import { FaqList } from '../../components/faq-list';
import { ErrorText, PrimaryButton, SoftButton, TextButton } from '../../components/form';
import { RestrictionsForm } from '../../components/restrictions-form';
import { Screen } from '../../components/screen';
import { kicker, useLocale } from '../../i18n';
import { failureText } from '../../lib/request';
import { paragraph, tokens } from '../../theme/tokens';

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
  /** 「怎么用」 was tapped: the common questions take the place of the start page. */
  const [help, setHelp] = useState(false);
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
  const canAsk = ready && status.remaining > 0;
  const starting = canAsk && exchanges.length === 0;

  function send(question: string) {
    setHelp(false);
    // An example can be tapped with the keyboard open, which would cover the answer.
    Keyboard.dismiss();
    void ask(question);
  }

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
    return <ChatInput waiting={waiting} onSend={send} />;
  }

  return (
    <Screen inTabs fill={starting && !help} scrollRef={scroll} footer={footer()}>
      <View style={styles.heading}>
        <View style={styles.titles}>
          <Kicker>{kicker('assistant.title')}</Kicker>
          <Title numberOfLines={1}>{t('assistant.title')}</Title>
        </View>
        {exchanges.length > 0 ? <TextButton title={t('assistant.new')} onPress={clear} /> : null}
        {starting ? (
          <TextButton
            icon={help ? undefined : 'help-circle-outline'}
            title={t(help ? 'plate.collapse' : 'assistant.howTo')}
            onPress={() => setHelp(!help)}
          />
        ) : null}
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
      ) : starting && !help ? (
        <ChatStart onAsk={send} />
      ) : (
        <FaqList />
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
  muted: {
    color: tokens.color.textSecondary,
    ...paragraph(tokens.fontSize.label),
  },
});
