import type Anthropic from '@anthropic-ai/sdk';
import type { ChatMessage } from '@fitplan/validators';
import { askForJson, type AskFailure, type MessagesClient, type TokenUsage } from '../ai/ask-json.ts';
import type { Effort } from '../ai/deepseek.ts';
import { foodOptions } from '../foods/food-options.ts';
import { cleanAnswer, type AnswerLocale, type AssistantAnswer } from './answer.ts';
import { splitFoods, type AssistantFood } from './food-rules.ts';
import { JSON_REMINDER, systemPrompt, type Situation } from './prompt.ts';

export interface AssistantInput {
  model: string;
  effort: Effort;
  /** Every food of `loadListedFoods`; what this user cannot have is taken out here. */
  foods: readonly AssistantFood[];
  situation: Situation;
  /** The user's day, "2026-12-24". */
  date: string;
  locale: AnswerLocale;
  /** Ends with the user's question. */
  messages: readonly ChatMessage[];
}

export type AssistantReply =
  | { kind: 'ok'; answer: AssistantAnswer; usage: TokenUsage }
  | { kind: 'failed'; reason: AskFailure; usage: TokenUsage };

/** Thinking counts toward this too; the answer itself is a few hundred tokens. */
const MAX_TOKENS = 8000;

/** Earlier answers go back as the JSON the model wrote them in, so it does not switch to plain text. */
function conversation(messages: readonly ChatMessage[]): Anthropic.MessageParam[] {
  const first = messages.findIndex((message) => message.role === 'user');
  return messages.slice(first).map(({ role, text }, index, all) => ({
    role,
    content: role === 'assistant' ? JSON.stringify({ text }) : index === all.length - 1 ? `${text}\n\n${JSON_REMINDER}` : text,
  }));
}

/** One question, one request. Network and API errors are thrown; an unusable or late answer is `failed`. */
export async function askAssistant(client: MessagesClient, input: AssistantInput, timeoutMs?: number): Promise<AssistantReply> {
  const { model, effort, situation, date, locale } = input;
  const { allowed, removed } = splitFoods(foodOptions(input.foods), situation.restrictions);
  const reply = await askForJson(
    client,
    {
      model,
      max_tokens: MAX_TOKENS,
      system: systemPrompt({ allowed, removed, situation, date, locale }),
      messages: conversation(input.messages),
      output_config: { effort },
    },
    timeoutMs,
  );
  if (reply.kind === 'failed') return reply;
  const answer = cleanAnswer(reply.json, { options: allowed, restrictions: situation.restrictions, locale });
  if (answer === null) return { kind: 'failed', reason: 'bad_output', usage: reply.usage };
  return { kind: 'ok', answer, usage: reply.usage };
}
