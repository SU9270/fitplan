import type Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { FoodOption } from './food-options.ts';
import { JSON_FORMAT, systemPrompt, USER_PROMPT } from './prompt.ts';
import { cleanRecognition, recognitionSchema, type RecognizedItem } from './recognition.ts';

/** The one SDK method used here, so tests can pass a fake. */
export interface MessagesClient {
  messages: {
    create(
      body: Anthropic.MessageCreateParamsNonStreaming,
      options?: { signal?: AbortSignal },
    ): PromiseLike<Anthropic.Message>;
  };
}

export type Effort = 'low' | 'medium' | 'high';

export interface RecognizeInput {
  model: string;
  /** A JPEG, base64 without a data: prefix. */
  jpegBase64: string;
  options: readonly FoodOption[];
  effort?: Effort;
  /** False for DeepSeek: its Claude-compatible API ignores the schema, so the message describes it. */
  structuredOutputs?: boolean;
}

export interface TokenUsage {
  /** Includes input read from a cache, so a cost worked out from this is never too low. */
  input: number;
  output: number;
}

export type Recognition =
  | { kind: 'ok'; items: RecognizedItem[]; usage: TokenUsage }
  | { kind: 'failed'; reason: 'refused' | 'cut_off' | 'bad_output' | 'too_slow'; usage: TokenUsage };

/** Thinking counts toward this too; the answer itself is a few hundred tokens. */
const MAX_TOKENS = 8000;
/** The app gives up after this long. */
const TIMEOUT_MS = 30_000;

function parseItems(message: Anthropic.Message, options: readonly FoodOption[]): RecognizedItem[] | null {
  const text = message.content.filter((block) => block.type === 'text').at(-1)?.text;
  if (text === undefined) return null;
  try {
    // Without a schema a model may add a code fence or a sentence around the object.
    const json = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1);
    const parsed = recognitionSchema.safeParse(JSON.parse(json));
    return parsed.success ? cleanRecognition(parsed.data, options) : null;
  } catch {
    return null;
  }
}

/** Everything that decides the answer, so a saved answer can be tied to it. */
export function recognitionRequest({
  model,
  jpegBase64,
  options,
  effort = 'medium',
  structuredOutputs = true,
}: RecognizeInput): Anthropic.MessageCreateParamsNonStreaming {
  return {
    model,
    max_tokens: MAX_TOKENS,
    system: systemPrompt(options),
    messages: [
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: jpegBase64 } },
          { type: 'text', text: structuredOutputs ? USER_PROMPT : `${USER_PROMPT}\n\n${JSON_FORMAT}` },
        ],
      },
    ],
    output_config: structuredOutputs ? { effort, format: zodOutputFormat(recognitionSchema) } : { effort },
  };
}

/** One photo, one request. Network and API errors are thrown; an unusable or late answer is `failed`. */
export async function recognizeMeal(client: MessagesClient, input: RecognizeInput, timeoutMs = TIMEOUT_MS): Promise<Recognition> {
  // The SDK's own `timeout` ends with the response headers. DeepSeek sends those at once and then
  // blank lines while the model works, so the whole answer needs its own limit.
  const signal = AbortSignal.timeout(timeoutMs);
  let message: Anthropic.Message;
  try {
    message = await client.messages.create(recognitionRequest(input), { signal });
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
  const items = message.stop_reason === 'end_turn' ? parseItems(message, input.options) : null;
  return items === null ? { kind: 'failed', reason: 'bad_output', usage } : { kind: 'ok', items, usage };
}
