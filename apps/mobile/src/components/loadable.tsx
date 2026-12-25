import type { ReactNode } from 'react';
import { ActivityIndicator } from 'react-native';
import { useLocale } from '../i18n';
import { failureText, type Failure } from '../lib/request';
import { tokens } from '../theme/tokens';
import { Tile } from './card';
import { ErrorText, PrimaryButton } from './form';

export type Loadable<T> = { state: 'loading' } | { state: 'error'; failure: Failure } | { state: 'ready'; data: T };

type Props<T> = {
  value: Loadable<T>;
  /** Absent: the reason is shown without a button to try again. */
  onRetry?: () => void;
  children: (data: T) => ReactNode;
};

/** The contents of a card whose data comes from the server: a spinner, why it failed, or the data. */
export function Loaded<T>({ value, onRetry, children }: Props<T>) {
  const { t } = useLocale();
  if (value.state === 'loading') {
    return <ActivityIndicator color={tokens.color.primary} accessibilityLabel={t('gate.loading')} />;
  }
  if (value.state === 'error') {
    return (
      <>
        <Tile>
          <ErrorText message={failureText(value.failure, t)} />
        </Tile>
        {onRetry ? <PrimaryButton title={t('gate.error.retry')} onPress={onRetry} /> : null}
      </>
    );
  }
  return children(value.data);
}
