import { scaleNutrients } from '@fitplan/core';
import { MAX_ANSWER_LENGTH, MAX_CHAT_MESSAGES, type ChatMessage } from '@fitplan/validators';
import type { AssistantReply, ReviewFood } from '../diary/api-types';
import type { Failure } from '../lib/request';

// The conversation lives in the memory of the assistant tab only (design doc
// 2026-12-24-diet-assistant-design.md, section 4): signing out or closing the app forgets it.

export type Answer = NonNullable<AssistantReply['answer']>;

export type Outcome =
  | { state: 'asking' }
  | { state: 'answered'; answer: Answer }
  /** The model gave nothing usable. */
  | { state: 'empty' }
  | { state: 'cancelled' }
  | { state: 'failed'; failure: Failure };

/** A question and what became of it. */
export interface Exchange {
  id: number;
  question: string;
  outcome: Outcome;
}

export const answered = (answer: Answer): Outcome => ({ state: 'answered', answer });
export const isAsking = (exchanges: readonly Exchange[]) => exchanges.some((exchange) => exchange.outcome.state === 'asking');

/** Adds a question; `again`: the id of the failed one it repeats, which is taken out. */
export function asked(exchanges: readonly Exchange[], id: number, question: string, again?: number): Exchange[] {
  return [...exchanges.filter((exchange) => exchange.id !== again), { id, question, outcome: { state: 'asking' } }];
}

/** Only a question still waiting takes an outcome, so an answer after 「取消」 changes nothing. */
export function settled(exchanges: readonly Exchange[], id: number, outcome: Outcome): Exchange[] {
  return exchanges.map((exchange) => (exchange.id === id && exchange.outcome.state === 'asking' ? { ...exchange, outcome } : exchange));
}

const nameOf = (food: ReviewFood) => food.nameZh ?? food.name;
const namesOf = (foods: readonly ReviewFood[]) => foods.map(nameOf).join('、');

/** An answer as the model reads it again. The notes in brackets are explained in its instructions. */
function answerText({ text, sets, foods }: Answer): string {
  const cards = sets.map((set) => (set.title ? `${set.title} (${namesOf(set.foods)})` : namesOf(set.foods)));
  return [text, cards.length > 0 ? `[Cards shown: ${cards.join('; ')}]` : '', foods.length > 0 ? `[Foods shown: ${namesOf(foods)}]` : '']
    .filter((part) => part !== '')
    .join('\n')
    .slice(0, MAX_ANSWER_LENGTH);
}

/** The `messages` of POST /api/assistant/messages: the latest answered questions, then the new one. */
export function messagesFor(exchanges: readonly Exchange[], question: string): ChatMessage[] {
  const pairs = exchanges.flatMap(({ question: earlier, outcome }): ChatMessage[][] =>
    outcome.state === 'answered'
      ? [[{ role: 'user', text: earlier }, { role: 'assistant', text: answerText(outcome.answer) }]]
      : [],
  );
  const room = Math.floor((MAX_CHAT_MESSAGES - 1) / 2);
  return [...pairs.slice(-room).flat(), { role: 'user', text: question }];
}

/** Calories of the foods in their usual amounts. Null when a food has no calorie data. */
export function usualKcal(foods: readonly ReviewFood[]): number | null {
  let total = 0;
  for (const food of foods) {
    const { kcal } = scaleNutrients(food.per100g, food.usual.grams);
    if (kcal === null) return null;
    total += kcal;
  }
  return Math.round(total);
}
