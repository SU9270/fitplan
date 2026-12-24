// Measure how well each model recognises our own meal photos (step 1 of the photo logging design,
// docs/superpowers/specs/2026-12-23-photo-logging-design.md). How to prepare the photos:
// docs/photo-eval.md.
//
//   pnpm --filter @fitplan/api photo:eval -- --dir <photo folder> --check   # check the answers, free
//   pnpm --filter @fitplan/api photo:eval -- --dir <photo folder>           # ask the models, costs money
//
// The folder holds the photos and answers.csv (`photo,food`). It must be outside this
// repository, which is public. Answers from the models are kept in <folder>/results, so running
// again only pays for photos, models or prompts that changed.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, parseEnv } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import sharp from 'sharp';
import { ALIAS_SEPARATOR } from '../src/foods/search-text.ts';
import { DEEPSEEK } from '../src/meal-photos/deepseek.ts';
import { foodOptions, type FoodOption } from '../src/meal-photos/food-options.ts';
import { recognitionRequest, recognizeMeal, type Effort, type Recognition, type RecognizeInput } from '../src/meal-photos/recognize.ts';
import { resolveAnswers, scorePhoto, summarize, verdict, type EvalFood, type ModelSummary, type PhotoAnswer } from './photo-eval/score.ts';

const API_DIR = fileURLToPath(new URL('..', import.meta.url));
const REPO_DIR = path.resolve(API_DIR, '..', '..');
const PROVIDERS = {
  anthropic: { keyName: 'ANTHROPIC_API_KEY', baseURL: undefined, structuredOutputs: true },
  deepseek: {
    keyName: 'DEEPSEEK_API_KEY',
    baseURL: process.env.DEEPSEEK_BASE_URL ?? DEEPSEEK.baseURL,
    structuredOutputs: DEEPSEEK.structuredOutputs,
  },
};
interface EvalModel {
  provider: keyof typeof PROVIDERS;
  /** USD per million tokens, December 2026. */
  price: { input: number; output: number };
  effort: Effort;
}
const MODELS: Record<string, EvalModel> = {
  // Peak price (01:00-04:00 and 06:00-10:00 UTC on weekdays); half of it at other times. Repeated
  // input is cheaper still, which one user's rare photos cannot count on.
  'deepseek-flash': { provider: 'deepseek', price: { input: 0.3, output: 1.2 }, effort: DEEPSEEK.effort },
  // Prompts up to 100K tokens.
  'claude-haiku-5-5': { provider: 'anthropic', price: { input: 0.1, output: 0.5 }, effort: 'medium' },
  'claude-sonnet-5-6': { provider: 'anthropic', price: { input: 2, output: 10 }, effort: 'medium' },
  'claude-opus-5-6': { provider: 'anthropic', price: { input: 4, output: 20 }, effort: 'medium' },
};
const EFFORTS: readonly Effort[] = ['low', 'medium', 'high'];
const PHOTO_FILE = /\.(jpe?g|png|heic|heif|webp)$/i;
/** What the app will upload: short edge 1024, JPEG quality 80. */
const SHORT_EDGE = 1024;
const JPEG_QUALITY = 80;
const PARALLEL_CALLS = 4;
const MAX_ATTEMPTS = 5;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Every shared food with a Chinese name, from the local database (same rule as `loadFoodOptions`). */
function loadFoods(): { options: FoodOption[]; foods: EvalFood[] } {
  const sql =
    "SELECT id, name_zh, aliases, category FROM foods WHERE source <> 'custom' AND name_zh IS NOT NULL AND kcal IS NOT NULL";
  const result = spawnSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'fitplan', '--local', '--json', '--command', sql], {
    cwd: API_DIR,
    encoding: 'utf8',
  });
  if (result.status !== 0) fail(`Reading the local food database failed:\n${result.stderr || result.stdout}`);
  type Row = { id: string; name_zh: string; aliases: string | null; category: string | null };
  const rows = (JSON.parse(result.stdout) as { results: Row[] }[])[0]?.results ?? [];
  if (rows.length === 0) fail('The local food database is empty: run food:import first.');
  const byId = new Map(rows.map((r) => [r.id, r]));
  const options = foodOptions(rows.map((r) => ({ id: r.id, nameZh: r.name_zh, category: r.category })));
  const foods = options.map(({ id, nameZh }) => ({
    id,
    nameZh,
    aliases: byId.get(id)?.aliases?.split(ALIAS_SEPARATOR) ?? [],
  }));
  return { options, foods };
}

/** iPhone photos, whatever the file is called: a renamed .HEIC still has HEIC inside. */
function isHeic(file: string): boolean {
  const head = Buffer.alloc(12);
  const fd = openSync(file, 'r');
  readSync(fd, head, 0, head.length, 0);
  closeSync(fd);
  return head.toString('latin1', 4, 8) === 'ftyp' && /^(hei|hev|mif1|msf1)/.test(head.toString('latin1', 8, 12));
}

/** Upright, short edge 1024, JPEG, no metadata (sharp drops EXIF, and with it the location). */
async function preparePhoto(file: string, workDir: string): Promise<string> {
  let source = file;
  if (isHeic(file)) {
    // sharp's prebuilt binaries cannot read HEIC; macOS can.
    source = path.join(workDir, `${path.basename(file)}.jpg`);
    const converted = spawnSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '100', file, '--out', source], { encoding: 'utf8' });
    if (converted.status !== 0 || !existsSync(source)) throw new Error('macOS could not convert this HEIC photo');
  }
  const jpeg = await sharp(source)
    .autoOrient()
    .resize({ width: SHORT_EDGE, height: SHORT_EDGE, fit: 'outside', withoutEnlargement: true })
    .jpeg({ quality: JPEG_QUALITY })
    .toBuffer();
  return jpeg.toString('base64');
}

/** Waits out rate limits and overload; only the attempt that answered is timed. */
async function askModel(client: Anthropic, input: RecognizeInput): Promise<{ recognition: Recognition; ms: number }> {
  for (let attempt = 1; ; attempt += 1) {
    const startedAt = performance.now();
    try {
      const recognition = await recognizeMeal(client, input);
      return { recognition, ms: Math.round(performance.now() - startedAt) };
    } catch (error) {
      const status = error instanceof Anthropic.APIError ? error.status : undefined;
      const temporary = status === 429 || (status !== undefined && status >= 500);
      if (!temporary || attempt === MAX_ATTEMPTS) throw error;
      const retryAfter = Number((error as InstanceType<typeof Anthropic.APIError>).headers?.get('retry-after'));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 2000 * 2 ** attempt);
    }
  }
}

async function inParallel<T>(items: readonly T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: limit }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

/** One decimal, so 79.6% does not look like the 80% it misses. */
const percent = (value: number) => `${(value * 100).toFixed(1)}%`;

// pnpm forwards the `--` separator; drop it so the flags after it are parsed.
const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== '--'),
  options: {
    dir: { type: 'string' },
    check: { type: 'boolean', default: false },
    model: { type: 'string', multiple: true },
    effort: { type: 'string' },
  },
});
if (!values.dir) fail('Usage: photo:eval -- --dir <photo folder> [--check] [--model <id>]... [--effort low|medium|high]');
const chosenEffort = EFFORTS.find((e) => e === values.effort);
if (values.effort && !chosenEffort) fail(`--effort must be one of ${EFFORTS.join(', ')}`);
for (const model of values.model ?? []) if (!MODELS[model]) fail(`Unknown model "${model}". Known: ${Object.keys(MODELS).join(', ')}`);

const dir = path.resolve(process.env.INIT_CWD ?? process.cwd(), values.dir);
if (!existsSync(dir)) fail(`No such folder: ${dir}`);
if (!path.relative(REPO_DIR, dir).startsWith('..')) fail('Keep the photos outside the repository: it is public.');
const answersFile = path.join(dir, 'answers.csv');
if (!existsSync(answersFile)) fail(`No answers.csv in ${dir}.`);

const { options, foods } = loadFoods();
const { photos, problems } = resolveAnswers(readFileSync(answersFile, 'utf8'), foods);
const files = readdirSync(dir).filter((name) => PHOTO_FILE.test(name));
for (const { photo } of photos) if (!files.includes(photo)) problems.push(`${photo}: in answers.csv, but there is no such photo`);
for (const file of files) if (!photos.some((p) => p.photo === file)) problems.push(`${file}: a photo without a row in answers.csv`);
if (photos.length === 0) problems.push('answers.csv has no photos');
if (problems.length > 0) fail(`Fix these first:\n  ${problems.join('\n  ')}`);

const workDir = mkdtempSync(path.join(tmpdir(), 'fitplan-photos-'));
const prepared = new Map<string, string>();
try {
  for (const { photo } of photos) {
    try {
      prepared.set(photo, await preparePhoto(path.join(dir, photo), workDir));
    } catch (error) {
      problems.push(`${photo}: cannot be read as a photo (${error instanceof Error ? error.message.split('\n')[0] : String(error)})`);
    }
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}
if (problems.length > 0) fail(`Fix these first:\n  ${problems.join('\n  ')}`);

console.log(`${photos.length} photos, ${options.length} foods in the list.`);
if (values.check) {
  for (const { photo, foods: listed } of photos) {
    console.log(`  ${photo}: ${listed.map((f) => `${f.ids.length === 0 ? '(not in library) ' : ''}${f.label}`).join(', ')}`);
  }
  process.exit(0);
}

const devVarsFile = path.join(API_DIR, '.dev.vars');
const devVars = existsSync(devVarsFile) ? parseEnv(readFileSync(devVarsFile, 'utf8')) : {};
/** Null without a key. Retries are done in askModel, so that waiting does not count as the model's time. */
function connect(provider: keyof typeof PROVIDERS): Anthropic | null {
  const { keyName, baseURL } = PROVIDERS[provider];
  const apiKey = process.env[keyName] || devVars[keyName];
  return apiKey ? new Anthropic({ apiKey, baseURL, maxRetries: 0 }) : null;
}
const clients = { anthropic: connect('anthropic'), deepseek: connect('deepseek') };
const models = Object.entries(MODELS).filter(([id, { provider }]) => {
  if (values.model && !values.model.includes(id)) return false;
  if (clients[provider]) return true;
  const { keyName } = PROVIDERS[provider];
  if (values.model) fail(`${id} needs ${keyName} in apps/api/.dev.vars (see docs/photo-eval.md).`);
  console.log(`Skipping ${id}: no ${keyName} in apps/api/.dev.vars.`);
  return false;
});
if (models.length === 0) fail('No API key found (see docs/photo-eval.md).');

const resultsDir = path.join(dir, 'results');
mkdirSync(resultsDir, { recursive: true });
interface SavedResult {
  photo: string;
  model: string;
  effort: Effort;
  ms: number;
  recognition: Recognition;
}

let calls = 0;
const summaries = new Map<string, ModelSummary>();
for (const [model, { provider, price, effort: usualEffort }] of models) {
  const client = clients[provider];
  if (!client) continue;
  const effort = chosenEffort ?? usualEffort;
  const { structuredOutputs } = PROVIDERS[provider];
  const results = new Map<string, SavedResult>();
  const errors: string[] = [];
  await inParallel(photos, PARALLEL_CALLS, async ({ photo }: PhotoAnswer) => {
    const input = { model, jpegBase64: prepared.get(photo) ?? '', options, effort, structuredOutputs };
    const hash = createHash('sha256').update(JSON.stringify(recognitionRequest(input))).digest('hex');
    const file = path.join(resultsDir, `${model}-${hash.slice(0, 16)}.json`);
    if (existsSync(file)) {
      results.set(photo, JSON.parse(readFileSync(file, 'utf8')) as SavedResult);
      return;
    }
    try {
      calls += 1;
      const result: SavedResult = { photo, model, effort, ...(await askModel(client, input)) };
      writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
      results.set(photo, result);
    } catch (error) {
      errors.push(`${photo}: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  console.log(`\n${model} (effort ${effort})`);
  const runs = photos.flatMap((answer) => {
    const result = results.get(answer.photo);
    if (!result) return [];
    const { recognition, ms } = result;
    const score = scorePhoto(answer, recognition.kind === 'ok' ? recognition.items : [], foods);
    const notes = [
      recognition.kind === 'failed' ? `no usable answer (${recognition.reason})` : '',
      score.missed.length > 0 ? `missed ${score.missed.join(', ')}` : '',
      score.extra.length > 0 ? `extra ${score.extra.join(', ')}` : '',
      score.acceptedUnlisted.length > 0 ? `accepted ${score.acceptedUnlisted.join(', ')}` : '',
    ].filter((note) => note !== '');
    console.log(`  ${answer.photo}: ${score.mainRight}/${score.mainTotal} foods, ${(ms / 1000).toFixed(1)} s${notes.length > 0 ? `; ${notes.join('; ')}` : ''}`);
    return [{ score, ms, usage: recognition.usage }];
  });
  if (errors.length > 0) {
    console.log(`  Not scored: ${errors.length} request(s) failed. Run again to retry only these.\n    ${errors.join('\n    ')}`);
    continue;
  }
  summaries.set(model, summarize(runs, price));
}

console.log(`\n${calls} photos sent now, the rest read from ${resultsDir}`);
if (summaries.size > 0) {
  console.table(
    Object.fromEntries(
      [...summaries].map(([model, s]) => [
        model,
        {
          'foods right (>= 80%)': percent(s.hitRate),
          'extra foods / photo': s.extraPerPhoto.toFixed(1),
          'median time (<= 10 s)': `${(s.medianMs / 1000).toFixed(1)} s`,
          'USD / 1000 photos': s.usdPer1000.toFixed(2),
          passed: s.passed,
        },
      ]),
    ),
  );
}
if (summaries.size < models.length) {
  console.log('Some models are incomplete: no verdict yet.');
  process.exitCode = 1;
} else {
  const result = verdict(summaries);
  if (result.kind === 'passes') console.log(`PASS. Cheapest model that passes: ${result.model}`);
  else if (result.kind === 'none') console.log('STOP. No model knows the foods well enough in time.');
  else console.log(`NO VERDICT. Only ${result.photos} photos, ${result.needed} are needed.`);
}
