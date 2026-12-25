import type { FoodRestrictions } from '@fitplan/validators';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { AssistantStatus } from '../diary/api-types';
import { localDate } from '../diary/dates';
import { useLocale } from '../i18n';
import { api, WAITS_FOR_AI } from '../lib/api';
import { mealAt } from '../library/library-view';
import { call, problemOfThrown, type Failure } from '../lib/request';
import { createInFlightGuard } from '../onboarding/in-flight';
import { answered, asked, messagesFor, settled, type Exchange, type Outcome } from './chat';
import { loadAssistantStatus, restrictionChanges, saveAssistantConsent } from './requests';

/** What the assistant tab knows and can do. The conversation is kept here, so it ends with the tab. */
export function useAssistant() {
  const { locale } = useLocale();
  const [status, setStatus] = useState<AssistantStatus | null>(null);
  const [loadFailure, setLoadFailure] = useState<Failure | null>(null);
  const [consentFailure, setConsentFailure] = useState<Failure | null>(null);
  const [agreeing, setAgreeing] = useState(false);
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const [runExclusive] = useState(createInFlightGuard);
  const nextId = useRef(0);
  /** The question being asked. A ref, so a double tap sends one request. */
  const running = useRef<number | null>(null);
  /** The allergies and avoided foods the conversation was held under. */
  const heldUnder = useRef<string | null>(null);
  const seenChanges = useRef(restrictionChanges());

  const clear = useCallback(() => {
    running.current = null;
    setExchanges([]);
  }, []);

  /** Old cards may hold a food the user has said they cannot have (also on another device), so they go. */
  const update = useCallback(
    (next: AssistantStatus) => {
      const restrictions = JSON.stringify(next.consented && !next.helpOnly ? next.restrictions : null);
      if (heldUnder.current !== null && heldUnder.current !== restrictions) clear();
      heldUnder.current = restrictions;
      setStatus(next);
    },
    [clear],
  );

  const load = useCallback(async () => {
    setLoadFailure(null);
    const out = await loadAssistantStatus();
    if (out.kind === 'failed') setLoadFailure(out.failure);
    if (out.kind !== 'ok') return;
    try {
      update(await out.res.json());
    } catch (thrown) {
      setLoadFailure({ action: 'profile.loadError', problem: problemOfThrown(thrown) });
    }
  }, [update]);

  // Also on coming back: the settings on the Me page change it, and a new day brings new questions.
  useFocusEffect(
    useCallback(() => {
      // Known without asking the server, so the old cards go even if it cannot be reached.
      if (seenChanges.current !== restrictionChanges()) {
        seenChanges.current = restrictionChanges();
        heldUnder.current = null;
        clear();
      }
      void load();
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void load();
      });
      return () => subscription.remove();
    }, [clear, load]),
  );

  function agree() {
    void runExclusive(async () => {
      setAgreeing(true);
      setConsentFailure(null);
      const out = await saveAssistantConsent(true);
      setAgreeing(false);
      if (out.kind === 'failed') setConsentFailure(out.failure);
      if (out.kind !== 'ok') return;
      seenChanges.current = restrictionChanges();
      if (status) update({ ...status, consented: true });
    });
  }

  /** `again`: the failed question this one repeats. */
  async function ask(text: string, again?: number) {
    const question = text.trim();
    if (question === '' || running.current !== null) return;
    const id = nextId.current++;
    running.current = id;
    setExchanges((current) => asked(current, id, question, again));

    const now = new Date();
    const json = { date: localDate(now), meal: mealAt(now), locale, messages: messagesFor(exchanges, question) };
    const out = await call('assistant.error', () => api.api.assistant.messages.$post({ json }, WAITS_FOR_AI));
    if (out.kind === 'signedOut') return;
    let outcome: Outcome;
    if (out.kind === 'failed') {
      outcome = { state: 'failed', failure: out.failure };
    } else {
      try {
        const { answer } = await out.res.json();
        outcome = answer ? answered(answer) : { state: 'empty' };
      } catch (thrown) {
        // The connection broke halfway through the answer.
        outcome = { state: 'failed', failure: { action: 'assistant.error', problem: problemOfThrown(thrown) } };
      }
    }
    // Cancelled, or the conversation was cleared.
    if (running.current !== id) return;
    running.current = null;
    setExchanges((current) => settled(current, id, outcome));
    // One question less is left; and after a refusal the page has to show what is missing.
    void load();
  }

  /** The question still counts: the server has already passed it on. */
  function cancel() {
    const id = running.current;
    if (id === null) return;
    running.current = null;
    setExchanges((current) => settled(current, id, { state: 'cancelled' }));
  }

  return {
    status,
    loadFailure,
    load,
    agree,
    agreeing,
    consentFailure,
    exchanges,
    ask,
    cancel,
    clear,
    restrictionsSaved: (restrictions: FoodRestrictions) => {
      seenChanges.current = restrictionChanges();
      if (status) update({ ...status, restrictions });
    },
  };
}
