import Anthropic from '@anthropic-ai/sdk';
import type { MessagesClient, TokenUsage } from './ask-json';
import { DEEPSEEK } from './deepseek';

/**
 * Runs `ask` with DeepSeek's client. Null when the request itself failed. Logs numbers only, never
 * what was sent or answered: `result` says in a few fixed words how it went.
 */
export async function askDeepSeek<T extends { usage: TokenUsage }>(
  log: string,
  apiKey: string,
  model: string,
  ask: (client: MessagesClient) => Promise<T>,
  result: (answer: T) => string,
): Promise<T | null> {
  const startedAt = Date.now();
  // No retries: each request may cost money, and the daily limits count one per request.
  const client = new Anthropic({ apiKey, baseURL: DEEPSEEK.baseURL, maxRetries: 0 });
  try {
    const answer = await ask(client);
    console.log(log, { model, ms: Date.now() - startedAt, result: result(answer), ...answer.usage });
    return answer;
  } catch (error) {
    // The message of an API error may repeat what was sent.
    const status = error instanceof Anthropic.APIError ? error.status : undefined;
    console.error(log, { model, ms: Date.now() - startedAt, result: 'request failed', status });
    return null;
  }
}
