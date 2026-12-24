import type { Meal } from '@fitplan/validators';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { PhotoStatus } from '../diary/api-types';
import type { Failure } from '../lib/request';
import { createInFlightGuard } from '../onboarding/in-flight';
import { capturePhoto, type Capture, type PhotoSource } from './capture';
import { loadPhotoStatus, savePhotoConsent } from './consent';
import { setCurrentPhoto } from './hand-over';

export type PhotoProblem = Exclude<Capture['kind'], 'ok' | 'cancelled'>;

/** From the 「拍照」 and 「从相册选」 buttons to the review page: consent first, then the photo. */
export function usePhotoEntry(date: string, meal: Meal, enabled: boolean) {
  // Null (loading, failed, or the server has no key): the buttons are not shown, search works as ever.
  const [status, setStatus] = useState<PhotoStatus | null>(null);
  /** The button that was tapped before the user had agreed: the consent page is open. */
  const [asking, setAsking] = useState<PhotoSource | null>(null);
  const [problem, setProblem] = useState<PhotoProblem | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [busy, setBusy] = useState(false);
  const [runExclusive] = useState(createInFlightGuard);

  // Also on coming back from the review page: one photo less is left.
  useFocusEffect(
    useCallback(() => {
      if (!enabled) return;
      let cancelled = false;
      void (async () => {
        const out = await loadPhotoStatus();
        if (out.kind !== 'ok') return;
        const next = await out.res.json();
        if (!cancelled) setStatus(next);
      })();
      return () => {
        cancelled = true;
      };
    }, [enabled]),
  );

  async function open(source: PhotoSource) {
    setProblem(null);
    const capture = await capturePhoto(source);
    if (capture.kind === 'ok') {
      setCurrentPhoto(capture.photo);
      router.push({ pathname: '/food/photo', params: { date, meal } });
    } else if (capture.kind !== 'cancelled') {
      setProblem(capture.kind);
    }
  }

  function start(source: PhotoSource) {
    if (!status) return;
    setFailure(null);
    if (status.consented) void runExclusive(() => open(source));
    else setAsking(source);
  }

  function agree() {
    if (asking === null) return;
    void runExclusive(async () => {
      setBusy(true);
      setFailure(null);
      const out = await savePhotoConsent(true);
      setBusy(false);
      if (out.kind === 'failed') setFailure(out.failure);
      if (out.kind !== 'ok') return;
      setStatus((current) => current && { ...current, consented: true });
      setAsking(null);
      await open(asking);
    });
  }

  return { status, asking: asking !== null, problem, failure, busy, start, agree, decline: () => setAsking(null) };
}
