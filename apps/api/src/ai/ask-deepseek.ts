import { APIError, BaseAnthropic } from '@anthropic-ai/sdk';
import { Messages } from '@anthropic-ai/sdk/resources/messages';
import type { MessagesClient, TokenUsage } from './ask-json';
import { DEEPSEEK } from './deepseek';

/**
 * The SDK's client with the one endpoint used here. The full `Anthropic` class brings every other
 * endpoint along, which made up a quarter of the deployed code.
 */
class MessagesOnlyClient extends BaseAnthropic {
  readonly messages = new Messages(this);
}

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
  const client = new MessagesOnlyClient({ apiKey, baseURL: DEEPSEEK.baseURL, maxRetries: 0 });
  try {
    const answer = await ask(client);
    console.log(log, { model, ms: Date.now() - startedAt, result: result(answer), ...answer.usage });
    return answer;
  } catch (error) {
    // The message of an API error may repeat what was sent.
    const status = error instanceof APIError ? error.status : undefined;
    console.error(log, { model, ms: Date.now() - startedAt, result: 'request failed', status });
    return null;
  }
}
