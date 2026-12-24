import type Anthropic from '@anthropic-ai/sdk';

/** The one SDK method used here, so tests can pass a fake. */
export interface MessagesClient {
  messages: {
    create(
      body: Anthropic.MessageCreateParamsNonStreaming,
      options?: { signal?: AbortSignal },
    ): PromiseLike<Anthropic.Message>;
  };
}

export interface TokenUsage {
  /** Includes input read from a cache, so a cost worked out from this is never too low. */
  input: number;
  output: number;
}

export type AskFailure = 'refused' | 'cut_off' | 'bad_output' | 'too_slow';
/** What the model answered (`json` unchecked), or why there is no usable answer. */
export type JsonAnswer =
  | { kind: 'ok'; json: unknown; usage: TokenUsage }
  | { kind: 'failed'; reason: AskFailure; usage: TokenUsage };

/** The app gives up after this long. */
const TIMEOUT_MS = 30_000;

function parseJson(message: Anthropic.Message): unknown {
  const text = message.content.filter((block) => block.type === 'text').at(-1)?.text;
  if (text === undefined) return undefined;
  try {
    // Without a schema a model may add a code fence or a sentence around the object.
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
  } catch {
    return undefined;
  }
}

/** One request, one JSON object. Network and API errors are thrown; an unusable or late answer is `failed`. */
export async function askForJson(
  client: MessagesClient,
  body: Anthropic.MessageCreateParamsNonStreaming,
  timeoutMs = TIMEOUT_MS,
): Promise<JsonAnswer> {
  // The SDK's own `timeout` ends with the response headers. DeepSeek sends those at once and then
  // blank lines while the model works, so the whole answer needs its own limit.
  const signal = AbortSignal.timeout(timeoutMs);
  let message: Anthropic.Message;
  try {
    message = await client.messages.create(body, { signal });
  } catch (error) {
    if (signal.aborted) return { kind: 'failed', reason: 'too_slow', usage: { input: 0, output: 0 } };
    throw error;
  }
  const { input_tokens, cache_read_input_tokens, cache_creation_input_tokens, output_tokens } = message.usage;
  const usage = {
    input: input_tokens + (cache_read_input_tokens ?? 0) + (cache_creation_input_tokens ?? 0),
    output: output_tokens,
  };
  if (message.stop_reason === 'refusal') return { kind: 'failed', reason: 'refused', usage };
  if (message.stop_reason === 'max_tokens') return { kind: 'failed', reason: 'cut_off', usage };
  // Anything else that is not a normal end (e.g. `schema_enforcement_failed`) must not be parsed.
  const json = message.stop_reason === 'end_turn' ? parseJson(message) : undefined;
  return json === undefined ? { kind: 'failed', reason: 'bad_output', usage } : { kind: 'ok', json, usage };
}
