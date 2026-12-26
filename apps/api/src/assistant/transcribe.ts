import { Converter } from 'opencc-js/t2cn';
import type { AnswerLocale } from './answer';

/** Runs on Cloudflare's own machines, next to this server (developers.cloudflare.com/workers-ai). */
const MODEL = '@cf/openai/whisper-large-v3-turbo';
/** Usual are 1 to 4 seconds. Less than the app waits, so the user learns what was wrong. */
const TIME_LIMIT_MS = 30_000;

export type Transcription = { kind: 'ok'; text: string } | { kind: 'failed'; reason: 'too_slow' | 'error' };

/**
 * A spoken question as text; empty when nobody spoke. Logs numbers only, never the recording or
 * the words.
 */
export async function transcribe(ai: Ai, audioBase64: string, locale: AnswerLocale): Promise<Transcription> {
  const startedAt = Date.now();
  try {
    const { text } = await ai.run(
      MODEL,
      {
        audio: audioBase64,
        // Leaves out the parts without a voice. Without it the model makes up words for a silent recording.
        vad_filter: true,
        // Short words alone do not tell the model the language. English is still written as English
        // with Chinese set (tried); users of the English app may speak either, so there it finds out.
        ...(locale === 'zh' && { language: 'zh' }),
      },
      { signal: AbortSignal.timeout(TIME_LIMIT_MS) },
    );
    console.log('[voice]', { ms: Date.now() - startedAt, result: text ? 'heard' : 'silent' });
    // The types say it is always a string; for a silent recording it is null.
    return { kind: 'ok', text: tidyTranscript(text ?? '') };
  } catch (error) {
    const reason = error instanceof Error && error.name === 'TimeoutError' ? 'too_slow' : 'error';
    // Not the error itself: its message may repeat what was sent.
    console.error('[voice]', { ms: Date.now() - startedAt, result: reason });
    return { kind: 'failed', reason };
  }
}

/** Made on first use: building it takes time that requests without a recording should not pay for. */
let toSimplified: ((text: string) => string) | undefined;

const CHINESE_MARK: Record<string, string> = { ',': '，', '?': '？', '!': '！', ':': '：', ';': '；' };

/**
 * The model writes some Mandarin recordings in Traditional characters, and Latin punctuation
 * between Chinese words. (A prompt in Simplified Chinese fixes the first, but then some sentences
 * end in a stray character.)
 */
export function tidyTranscript(heard: string): string {
  toSimplified ??= Converter({ from: 't', to: 'cn' });
  return toSimplified(heard.trim()).replace(
    /(?<=\p{Script=Han})\s*([,?!:;])\s*|\s*([,?!:;])\s*(?=\p{Script=Han})/gu,
    (_, after?: string, before?: string) => CHINESE_MARK[after ?? before ?? ''] ?? '',
  );
}
