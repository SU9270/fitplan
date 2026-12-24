import type Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { askForJson, type AskFailure, type MessagesClient, type TokenUsage } from '../ai/ask-json.ts';
import type { Effort } from '../ai/deepseek.ts';
import type { FoodOption } from '../foods/food-options.ts';
import { JSON_FORMAT, systemPrompt, USER_PROMPT } from './prompt.ts';
import { cleanRecognition, recognitionSchema, type RecognizedItem } from './recognition.ts';

export interface RecognizeInput {
  model: string;
  /** A JPEG, base64 without a data: prefix. */
  jpegBase64: string;
  options: readonly FoodOption[];
  effort?: Effort;
  /** False for DeepSeek: its Claude-compatible API ignores the schema, so the message describes it. */
  structuredOutputs?: boolean;
}

export type Recognition =
  | { kind: 'ok'; items: RecognizedItem[]; usage: TokenUsage }
  | { kind: 'failed'; reason: AskFailure; usage: TokenUsage };

/** Thinking counts toward this too; the answer itself is a few hundred tokens. */
const MAX_TOKENS = 8000;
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
export async function recognizeMeal(client: MessagesClient, input: RecognizeInput, timeoutMs?: number): Promise<Recognition> {
  const answer = await askForJson(client, recognitionRequest(input), timeoutMs);
  if (answer.kind === 'failed') return answer;
  const { usage } = answer;
  const parsed = recognitionSchema.safeParse(answer.json);
  if (!parsed.success) return { kind: 'failed', reason: 'bad_output', usage };
  return { kind: 'ok', items: cleanRecognition(parsed.data, input.options), usage };
}
