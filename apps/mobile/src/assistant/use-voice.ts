import { MAX_RECORDING_SECONDS } from '@fitplan/validators';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  type RecordingOptions,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useLocale } from '../i18n';
import { api, WAITS_FOR_AI } from '../lib/api';
import { callJson, type Failure } from '../lib/request';
import { LEVEL_MS, loudness, withLevel } from './voice-level';

const SPEECH: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  // Speech needs no more than this: a minute is about 0.25 MB instead of 1 MB.
  sampleRate: 16_000,
  numberOfChannels: 1,
  bitRate: 32_000,
  // For the sound wave.
  isMeteringEnabled: true,
};

/** `starting`: asking for the microphone. `working`: the server turns the recording into text. */
export type VoicePhase = 'idle' | 'starting' | 'recording' | 'working';

export type VoiceProblem =
  /** The user refused the microphone; iOS does not ask twice, so only the system settings help. */
  | { kind: 'denied' }
  | { kind: 'unrecorded' }
  /** Recorded, but nobody spoke. */
  | { kind: 'silent' }
  | { kind: 'failed'; failure: Failure };

/**
 * A spoken question: record, have the server turn it into text, hand the text to `onHeard`. The
 * recording is a file only for as long as it takes to send it.
 */
export function useVoice(onHeard: (text: string) => void) {
  const { locale } = useLocale();
  const recorder = useAudioRecorder(SPEECH);
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [seconds, setSeconds] = useState(0);
  /** How loud it was, one per `LEVEL_MS` of the recording. */
  const [levels, setLevels] = useState<readonly number[]>([]);
  const [problem, setProblem] = useState<VoiceProblem | null>(null);
  /** The same as `phase`, but true at once: a double tap or the clock must not do a step twice. */
  const now = useRef<VoicePhase>('idle');
  /** Goes up with every recording and every cancel, so nothing arrives from one that was given up. */
  const run = useRef(0);
  const file = useRef<string | null>(null);

  const go = useCallback((next: VoicePhase) => {
    now.current = next;
    setPhase(next);
  }, []);

  /** Stops the microphone; `read` gets the recording before the file is deleted. */
  const stop = useCallback(
    async <T>(read?: (recording: File) => Promise<T>): Promise<T | undefined> => {
      const uri = file.current;
      file.current = null;
      try {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: false });
        return uri && read ? await read(new File(uri)) : undefined;
      } finally {
        if (uri) deleteFile(uri);
      }
    },
    [recorder],
  );

  const cancel = useCallback(() => {
    run.current += 1;
    // While it is still starting, `start` sees that it was cancelled and stops by itself.
    if (now.current === 'recording') void stop().catch(() => undefined);
    go('idle');
  }, [go, stop]);

  async function start() {
    if (now.current !== 'idle') return;
    const mine = ++run.current;
    setProblem(null);
    go('starting');
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (mine !== run.current) return;
      if (!granted) {
        setProblem({ kind: 'denied' });
        return go('idle');
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      file.current = recorder.uri;
      if (mine !== run.current) return void (await stop());
      recorder.record();
      setSeconds(0);
      setLevels([]);
      go('recording');
    } catch (thrown) {
      console.warn('[fitplan] voice: could not record', thrown);
      if (mine !== run.current) return;
      setProblem({ kind: 'unrecorded' });
      go('idle');
    }
  }

  async function finish() {
    if (now.current !== 'recording') return;
    const mine = run.current;
    go('working');
    let audioBase64: string | undefined;
    try {
      audioBase64 = await stop((recording) => recording.base64());
    } catch (thrown) {
      console.warn('[fitplan] voice: could not read the recording', thrown);
    }
    if (mine !== run.current) return;
    if (!audioBase64) {
      setProblem({ kind: 'unrecorded' });
      return go('idle');
    }
    const json = { audioBase64, locale };
    const out = await callJson('assistant.voice.error', () => api.api.assistant.transcriptions.$post({ json }, WAITS_FOR_AI));
    if (mine !== run.current || out.kind === 'signedOut') return;
    go('idle');
    if (out.kind === 'failed') setProblem({ kind: 'failed', failure: out.failure });
    else if (out.body.text === '') setProblem({ kind: 'silent' });
    else onHeard(out.body.text);
  }

  // The clock's effect starts once per recording, and must still finish with the latest `finish`.
  const latestFinish = useRef(finish);
  useEffect(() => {
    latestFinish.current = finish;
  });
  useEffect(() => {
    if (phase !== 'recording') return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const ms = Date.now() - startedAt;
      const passed = Math.floor(ms / 1000);
      setSeconds(Math.min(passed, MAX_RECORDING_SECONDS));
      const level = loudness(recorder.getStatus().metering);
      setLevels((before) => withLevel(before, Math.round(ms / LEVEL_MS), level));
      // Stopped by the system (a phone call, Siri): take what was said until then.
      if (passed >= MAX_RECORDING_SECONDS || !recorder.isRecording) void latestFinish.current();
    }, LEVEL_MS);
    return () => clearInterval(timer);
  }, [phase, recorder]);

  // Never record while the user is on another page or in another app.
  useFocusEffect(
    useCallback(() => {
      const subscription = AppState.addEventListener('change', (state) => {
        // Not while starting: on Android the question for the microphone counts as another app.
        if (state === 'background' && now.current === 'recording') cancel();
      });
      return () => {
        subscription.remove();
        if (now.current === 'starting' || now.current === 'recording') cancel();
      };
    }, [cancel]),
  );

  return { phase, seconds, levels, problem, start, finish, cancel, forgetProblem: () => setProblem(null) };
}

function deleteFile(uri: string): void {
  try {
    new File(uri).delete();
  } catch (thrown) {
    console.warn('[fitplan] voice: recording not deleted', thrown);
  }
}
