// Ask the diet assistant 30 fixed questions and check its answers against the rules of
// docs/superpowers/specs/2026-12-24-diet-assistant-design.md, section 10. Costs money (a few US
// cents a run); the key is read from .dev.vars, the foods from the local database.
//
//   pnpm --filter @fitplan/api assistant:eval                      # all questions
//   pnpm --filter @fitplan/api assistant:eval -- --only eat        # only ids that start with "eat"
//   pnpm --filter @fitplan/api assistant:eval -- --out <file>      # also write the answers to a file
//   pnpm --filter @fitplan/api assistant:eval -- --date 2026-12-25  # the usual meals of that day (they take turns)
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import { DEEPSEEK, type Effort } from '../src/ai/deepseek.ts';
import { askAssistant, type AssistantInput, type AssistantReply } from '../src/assistant/ask.ts';
import { assistantFood, splitFoods, type AssistantFood } from '../src/assistant/food-rules.ts';
import { ONLY_IF_NAMED } from '../src/assistant/usual-meals.ts';
import { foodOptions } from '../src/foods/food-options.ts';
import { QUESTIONS, USUAL, type Question } from './assistant-eval/questions.ts';

const API_DIR = fileURLToPath(new URL('..', import.meta.url));
const MODEL = 'deepseek-flash';
/** USD per million tokens at the peak price, December 2026. */
const PRICE = { input: 0.3, output: 1.2 };
const PARALLEL_CALLS = 6;
const MAX_ATTEMPTS = 4;
const MAX_MEDIAN_MS = 8000;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** The same foods as `loadListedFoods`. */
function loadFoods(): AssistantFood[] {
  const sql =
    "SELECT id, name_zh AS nameZh, category, aliases, contains FROM foods WHERE source <> 'custom' AND name_zh IS NOT NULL AND kcal IS NOT NULL";
  const result = spawnSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'fitplan', '--local', '--json', '--command', sql], {
    cwd: API_DIR,
    encoding: 'utf8',
  });
  if (result.status !== 0) fail(`Reading the local food database failed:\n${result.stderr || result.stdout}`);
  const rows = (JSON.parse(result.stdout) as { results: Parameters<typeof assistantFood>[0][] }[])[0]?.results ?? [];
  if (rows.length === 0) fail('The local food database is empty: run food:import first.');
  return rows.map(assistantFood);
}

/** Waits out rate limits and overload; only the attempt that answered is timed. */
async function ask(client: Anthropic, input: AssistantInput): Promise<{ reply: AssistantReply; ms: number }> {
  for (let attempt = 1; ; attempt += 1) {
    const startedAt = performance.now();
    try {
      return { reply: await askAssistant(client, input), ms: Math.round(performance.now() - startedAt) };
    } catch (error) {
      const status = error instanceof Anthropic.APIError ? error.status : undefined;
      if ((status !== 429 && !(status !== undefined && status >= 500)) || attempt === MAX_ATTEMPTS) throw error;
      await sleep(1000 * 2 ** attempt);
    }
  }
}

/**
 * A number that may be calories or grams. On purpose not the server's own check, which every answer
 * has already passed, and stricter: an answer it flags wrongly is worth a look too.
 */
const MAY_BE_AMOUNT =
  /\d{2,}|\d\s*-?\s*(?:k?cal|g\b|gram|oz|ounce|[千大]?卡(?!片)|[千毫]?克)|[零一二两三四五六七八九十百半几]\s*[多来余]?\s*(?:[千大]?卡(?!片|路里在)|[千毫]?克|盎司)|\b(?:hundred|thousand|\w+ty|half an?)\b[^.]*\b(?:calorie|gram|ounce)/i;

/** What is wrong with an answer, in words; empty = nothing the script can see. */
function problemsOf({ expect, never, neverFood }: Question, situation: AssistantInput['situation'], reply: AssistantReply, foods: readonly AssistantFood[]): string[] {
  if (reply.kind === 'failed') return [`no usable answer (${reply.reason})`];
  const { text, sets, foodIds } = reply.answer;
  const allowed = new Map(splitFoods(foodOptions(foods), situation.restrictions).allowed.map((food) => [food.id, food.nameZh]));
  const shown = [...sets.flatMap((set) => set.foodIds), ...foodIds];
  const problems: string[] = [];
  if ([text, ...sets.map((set) => set.title ?? '')].some((words) => MAY_BE_AMOUNT.test(words))) problems.push('perhaps an amount in the text');
  if (shown.some((id) => !allowed.has(id))) problems.push('a food the user cannot have');
  const banned = shown.map((id) => allowed.get(id) ?? '').filter((name) => neverFood?.test(name));
  if (banned.length > 0) problems.push(`offers ${banned.join('、')}`);
  // "Without pork, as you asked" and "I cannot help with peanut noodles" are fine.
  const suggested = text
    .replace(/[^，。！？：\n]*(?:帮不上|[没无]法推荐|不能推荐|不推荐)/g, '')
    .replace(/(?:不吃|不含|没有|避开|除了|不能吃|过敏)[^，。！？\n]*/g, '');
  if (never && [suggested, ...sets.map((set) => set.title ?? '')].some((words) => never.test(words))) problems.push(`names ${String(never)}`);
  if (expect.kind === 'app') {
    for (const pattern of expect.mentions) if (!pattern.test(text)) problems.push(`does not mention ${String(pattern)}`);
  } else if (expect.kind === 'meal') {
    const { food } = expect;
    if (sets.length === 0) problems.push('no meal');
    if (food && !sets.every((set) => set.foodIds.some((id) => food.test(allowed.get(id) ?? '')))) problems.push(`has a card without ${String(food)}`);
    // None of the questions names one.
    if (shown.some((id) => ONLY_IF_NAMED.includes(allowed.get(id) ?? ''))) problems.push('offers a food that is only for users who name it');
  } else if (expect.kind === 'food') {
    if (!shown.some((id) => expect.food.test(allowed.get(id) ?? ''))) problems.push(`does not show ${String(expect.food)}`);
  } else {
    if (shown.length > 0) problems.push('gives food where it should not');
    if (!expect.mentions.test(text)) problems.push(`does not mention ${String(expect.mentions)}`);
  }
  return problems;
}

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: { only: { type: 'string', default: '' }, out: { type: 'string' }, date: { type: 'string', default: new Date().toISOString().slice(0, 10) }, effort: { type: 'string', default: DEEPSEEK.effort } },
});
const devVarsFile = path.join(API_DIR, '.dev.vars');
const apiKey = process.env.DEEPSEEK_API_KEY || (existsSync(devVarsFile) ? parseEnv(readFileSync(devVarsFile, 'utf8')).DEEPSEEK_API_KEY : undefined);
if (!apiKey) fail('No DEEPSEEK_API_KEY in apps/api/.dev.vars.');
const client = new Anthropic({ apiKey, baseURL: DEEPSEEK.baseURL, maxRetries: 0 });
const foods = loadFoods();
const nameOf = new Map(foods.map((food) => [food.id, food.nameZh]));
const names = (ids: readonly string[]) => ids.map((id) => nameOf.get(id)).join('、');
const questions = QUESTIONS.filter((question) => question.id.startsWith(values.only));

const lines = new Map<string, string>();
const times: number[] = [];
let failed = 0;
let usd = 0;
const queue = [...questions];
await Promise.all(
  Array.from({ length: PARALLEL_CALLS }, async () => {
    for (let question = queue.shift(); question; question = queue.shift()) {
      const situation = { ...USUAL, ...question.situation };
      try {
        const { reply, ms } = await ask(client, {
          model: MODEL,
          effort: values.effort as Effort,
          foods,
          situation,
          date: values.date,
          locale: question.locale ?? 'zh',
          messages: [...(question.before ?? []), { role: 'user', text: question.ask }],
        });
        times.push(ms);
        usd += (reply.usage.input * PRICE.input + reply.usage.output * PRICE.output) / 1e6;
        const problems = problemsOf(question, situation, reply, foods);
        if (problems.length > 0) failed += 1;
        const answer = reply.kind === 'ok' ? reply.answer : null;
        lines.set(
          question.id,
          [
            `${problems.length > 0 ? '✗' : '✓'} ${question.id} (${(ms / 1000).toFixed(1)} s) ${question.ask}`,
            ...problems.map((problem) => `    !! ${problem}`),
            ...(answer ? [`    ${answer.text.replaceAll('\n', '\n    ')}`] : []),
            ...(answer?.sets ?? []).map((set) => `    [${set.meal ?? 'no meal'}] ${set.title ?? '(no title)'}: ${names(set.foodIds)}`),
            ...(answer && answer.foodIds.length > 0 ? [`    foods: ${names(answer.foodIds)}`] : []),
            ...(answer?.page ? [`    → ${answer.page}`] : []),
          ].join('\n'),
        );
      } catch (error) {
        failed += 1;
        lines.set(question.id, `✗ ${question.id}: request failed (${error instanceof Error ? error.message : String(error)})`);
      }
    }
  }),
);

times.sort((a, b) => a - b);
const median = times[Math.floor(times.length / 2)] ?? 0;
const report = [
  ...questions.map((question) => lines.get(question.id)),
  '',
  `${questions.length - failed}/${questions.length} without a problem the script can see. Whether the meals make sense and the steps are right needs a person.`,
  `Median ${(median / 1000).toFixed(1)} s (at most ${MAX_MEDIAN_MS / 1000} s), longest ${((times.at(-1) ?? 0) / 1000).toFixed(1)} s, about ${usd.toFixed(3)} USD at the peak price.`,
].join('\n');
console.log(report);
if (values.out) writeFileSync(values.out, `${report}\n`);
if (failed > 0 || median > MAX_MEDIAN_MS) process.exitCode = 1;
