# 拍照记录第 1 步 Implementation Plan

> 2026-12-24: stopped at 5 of 20 photos (75 % of the foods right on average, below the gate). The owner decided to go on with steps 2 and 3, see `2026-12-24-photo-logging-steps-2-3.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the existing bug that writing 6 or more diary rows at once fails, and build the script that measures how well each model recognises our own meal photos, so the spec's gate (第 9 节) can be decided.

**Architecture:** The recognition itself (food list, prompt, output check, one API call) lives in `apps/api/src/meal-photos/` as plain modules that both Node and the Worker can run, so step 2's endpoint reuses exactly what was measured. The script in `apps/api/scripts/` only reads photos and answers, calls that code, and scores.

**Tech Stack:** Hono + Drizzle + D1 (vitest with `@cloudflare/vitest-plugin`); Node 24 running `.ts` directly; new in `apps/api`: `@anthropic-ai/sdk` 1.25.0, `zod` 4.6.7 (the version `packages/validators` uses), dev-only `sharp` 0.35.5 (already in the lockfile).

**Spec:** `docs/superpowers/specs/2026-12-23-photo-logging-design.md` (approved 2026-12-23)

**Not in this plan:** spec steps 2–4 (endpoints, consent, app screens, phone test). Which model is used, and whether grams are pre-filled at all, depends on this step's result. They get their own plan after it.

## Global Constraints

- **Never commit or push.** The owner says when. The tree already holds unrelated uncommitted work (`today.tsx`, `meal-card.tsx`, `CLAUDE.md`); leave it alone.
- The repo is public: photos, answers and results stay outside it. The script refuses a photo folder inside the repo.
- The key is read from `apps/api/.dev.vars` (`ANTHROPIC_API_KEY`), never from an argument, and is never printed.
- The model never supplies nutrition. Calories always come from the `foods` table.
- Models compared: `claude-haiku-5-5`, `claude-sonnet-5-6`, `claude-opus-5-6`.
- Gate values from the spec: main foods right ≥ 80 %; median kcal error per weighed meal ≤ 25 %; median time ≤ 10 s; pick the cheapest model that passes.
- Checks from the spec: unknown code → no food; grams 5–2000, rounded to 5; same food merged; at most 15 items; names at most 40 characters.
- Photo sent: short edge 1024 px, JPEG quality 80, metadata removed.
- Files under `src/` that Node runs need explicit `.ts` imports (as `src/foods/usda-import.ts`).

## Review Focus

1. **A phone photo stored sideways (EXIF orientation) or in HEIC.** It must reach the model upright, or the result measures the wrong thing. (Task 3, steps 4–5.)
2. **An answer name that fits several foods, or a typo** ("米饭" fits four entries). It must stop with the candidates before any paid call, never be scored as a miss. (Task 3, `resolveAnswers` tests.)
3. **A model that refuses, is cut off, or returns broken JSON.** Counts as nothing recognised for that photo; the run goes on. (Task 2 and Task 3 tests.)
4. **Running again after fixing the answers.** Must not pay again for the same photo, model and prompt. (Task 3, step 5.)
5. **A meal with a food the library lacks.** No calories exist for it on either side, so it must not count as a calorie error. (Task 3, `scorePhoto` tests.)

---

### Task 1: Write many diary rows without hitting D1's limit

**Files:**
- Create: `apps/api/src/db/insert-chunks.ts`
- Modify: `apps/api/src/diary/diary-service.ts` (`insertSnapshots`), `apps/api/src/diary/template-service.ts` (`createTemplate`)
- Test: `apps/api/test/logging-efficiency.test.ts`

**Interfaces:**
- Produces: `insertChunks<T extends object>(rows: readonly T[]): T[][]` — consecutive chunks whose bound values stay within 100 (`D1_MAX_BOUND_PARAMETERS`), sized by the row with the most keys.
- `insertSnapshots` keeps its signature. All rows are written or none (`db.batch`).

- [ ] **Step 1: Failing tests** in `logging-efficiency.test.ts`: `it.each([5, 6, 20])`
  - "copies a day of %i entries": log n entries yesterday with quantities 1…n, copy → 201 `{ copied: n }`, and today's quantities are 1…n in order.
  - "saves and applies a meal of %i items": create template → 201 with n items in order; apply to today → 201 `{ copied: n }`, quantities 1…n in order.
- [ ] **Step 2:** `pnpm --filter @fitplan/api exec vitest run test/logging-efficiency.test.ts` → the 6 and 20 cases FAIL with 500, the 5 cases pass.
- [ ] **Step 3:** Implement `insertChunks` and use it in both services, each chunk one statement of a single `db.batch`. The template row stays the first statement of its batch.
- [ ] **Step 4:** Same command → PASS. Then `pnpm --filter @fitplan/api test` → all pass.

### Task 2: Recognition code (food list, prompt, output check, one call)

**Files:**
- Modify: `apps/api/package.json` (dependencies above)
- Create: `apps/api/src/meal-photos/food-options.ts`, `recognition.ts`, `prompt.ts`, `recognize.ts`
- Test: `apps/api/test/meal-photos.test.ts`

**Interfaces:**
- `food-options.ts`: `interface ListedFood { id: string; nameZh: string; category: string | null }`; `interface FoodOption { code: number; id: string; nameZh: string }`; `foodOptions(foods: readonly ListedFood[]): FoodOption[]` — sorted by id, codes from 1, without dry or raw entries.
- `recognition.ts`: `recognitionSchema` (Zod: `{ items: { code: number | null, name: string, grams: number }[] }`); `interface RecognizedItem { foodId: string | null; name: string; grams: number }`; `cleanRecognition(raw: z.infer<typeof recognitionSchema>, options: readonly FoodOption[]): RecognizedItem[]`.
- `prompt.ts`: `systemPrompt(options: readonly FoodOption[]): string`; `USER_PROMPT: string`.
- `recognize.ts`: `recognizeMeal(client: MessagesClient, input: { model: string; jpegBase64: string; options: readonly FoodOption[]; effort?: 'low' | 'medium' | 'high' }, request?: { timeout?: number; signal?: AbortSignal }): Promise<Recognition>` with `type Recognition = { kind: 'ok'; items: RecognizedItem[]; usage: TokenUsage } | { kind: 'failed'; reason: 'refused' | 'cut_off' | 'bad_output'; usage: TokenUsage }`, `TokenUsage = { input: number; output: number }`. `MessagesClient` is the part of the SDK client it uses, so tests pass a fake. API and network errors are thrown.

- [ ] **Step 1: Failing tests**
  - `foodOptions` drops `方便面（干）` (Cereal Grains and Pasta), `五花肉（生）`, `鸡腿肉（生，去皮）`, `三文鱼（养殖，生）`, `绿豆（干）` (Legumes); keeps `番茄（生）` (Vegetables and Vegetable Products), `腰果（生）` (Nut and Seed Products), `酱油（生抽）`, `生姜`, `豆干`; same codes whatever the input order.
  - With the shipped `data/usda-zh.csv` names (`?raw` import), none of 方便面, 粉丝, 五花肉, 鱿鱼 is left.
  - `cleanRecognition`: code 9999 → `foodId: null` keeping the name; grams 3 → 5, 182 → 180, 9000 → 2000; the same code twice → one item with the sum; two unlisted items with the same name → one; a listed item takes the list's name; a 60-character name → 40; unlisted with a blank name → dropped; 20 items → 15.
  - `recognizeMeal` with a fake client: sends the image block before the text, `media_type: 'image/jpeg'`, the given model and `output_config.format`; `stop_reason` `refusal` → `refused`, `max_tokens` → `cut_off`, `schema_enforcement_failed` or invalid JSON → `bad_output`; `end_turn` → cleaned items; a thrown error passes through.
  - `systemPrompt` contains every option as `code name` and never the words calorie/kcal except in the sentence that forbids them.
- [ ] **Step 2:** `pnpm --filter @fitplan/api exec vitest run test/meal-photos.test.ts` → FAIL (modules missing).
- [ ] **Step 3:** Implement. A name is dry or raw when one of the comma-separated words in its （） is exactly 生 or 干; the two kept categories are exempt. Prompt rules come from spec 第 5 节. Effort defaults to `medium`, `max_tokens` 8000 (thinking counts toward it).
- [ ] **Step 4:** Same command → PASS (this also shows the SDK loads in the Workers runtime). `pnpm --filter @fitplan/api typecheck` → exit 0.

### Task 3: The measuring script

**Files:**
- Create: `apps/api/scripts/photo-eval/score.ts` (pure), `apps/api/scripts/eval-photos.ts` (CLI)
- Modify: `apps/api/package.json` (`"photo:eval": "node scripts/eval-photos.ts"`), `apps/api/.dev.vars.example`
- Test: `apps/api/test/photo-eval.test.ts`

**Interfaces:**
- Consumes: everything Task 2 produces.
- Answers file `answers.csv` in the photo folder: header `photo,food,grams`, one row per food. `food` is a library name; `a|b` accepts either and uses the first for calories; a leading `?` means "not in the library". `grams` empty = not weighed.
- `score.ts`:
  - `resolveAnswers(csv: string, foods: readonly EvalFood[]): { photos: PhotoAnswer[]; problems: string[] }`
  - `scorePhoto(answer: PhotoAnswer, items: readonly RecognizedItem[], foods): PhotoScore`
  - `summarize(runs: readonly { score: PhotoScore; ms: number; usage: TokenUsage }[], price: { input: number; output: number }): ModelSummary` with `hitRate`, `medianKcalError`, `meanKcalBias`, `medianGramsError`, `medianMs`, `usdPer1000`, `passed`.

- [ ] **Step 1: Failing tests**
  - `resolveAnswers`: exact name; unique alias; `米饭` → a problem listing the candidates; unknown name → a problem; `?老干妈` → not in library; non-numeric or negative grams → a problem naming the row.
  - `scorePhoto`: main foods exclude oils (菜籽油, 大豆油, 橄榄油); a `|` alternative counts; a `?` food is right only when the model returned an unlisted item, one for one; kcal error = |recognised − true| ÷ true over library foods only; `null` when any library food is unweighed; nothing recognised → 0 hits and error 1.
  - `summarize`: medians for odd and even counts; `passed` only when all three gate values hold; exactly 0.80, 0.25 and 10 000 ms pass; no weighed photo → `medianKcalError: null` and not passed.
- [ ] **Step 2:** `pnpm --filter @fitplan/api exec vitest run test/photo-eval.test.ts` → FAIL. Implement `score.ts`. → PASS.
- [ ] **Step 3:** The CLI. `pnpm --filter @fitplan/api photo:eval -- --dir <folder> [--check] [--model <id>]… [--effort <level>]`. Foods come from the local D1 through `wrangler d1 execute --local --json`. Order: folder outside the repo → answers resolved, every photo in the file exists and every photo in the folder has answers (all problems listed at once, exit 1) → `--check` stops here → key present → photos prepared → 4 calls at a time per model → table, per-photo lines, verdict.
- [ ] **Step 4: Photo preparation.** HEIC goes through macOS `sips` to JPEG; then `sharp`: auto-orient, short edge 1024 (never enlarge), JPEG 80, no metadata.
- [ ] **Step 5: Saved results.** One JSON file per photo and model in `<folder>/results/`, named by a hash of model, effort, prompt and image bytes. A second run reads it instead of calling. Failures from the API (network, 429, 5xx) are not saved.
  - Verify without a key, in the scratchpad: a sideways JPEG and a HEIC made with `sips` come out upright, 1024 on the short edge, with no EXIF; `--check` finds a bad name; a run without a key stops with a clear message. Verify the paid path with a local fake API server (`ANTHROPIC_BASE_URL`): first run N calls, second run 0.
- [ ] **Step 6:** `pnpm typecheck && pnpm test` → all pass.

### Task 4: What the owner has to prepare

- [ ] **Step 1:** Write `docs/photo-eval.md` in Chinese for a non-engineer: which photos, how to weigh (cooked weight; oil by weighing the bottle before and after), where to put them, that the list of foods can simply be sent in chat, how to put the key into `.dev.vars`, the two commands.
- [ ] **Step 2:** Spec status → 已确认; `CLAUDE.md` candidate 0 → approved, step 1 script ready, waiting for photos and key.

## Execution record (2026-12-23)

Tasks 1–4 done in one session, nothing committed. All tests pass (API 158, core 76, validators 31, mobile 22 suites). The script was run end to end only against a local fake server; no real model has been asked yet.

Changed after an independent review, each with a test that failed first or a run that showed it:

- The same food on two rows is added up; before, the second row was always a miss.
- "Not in the list" no longer earns a point when the model used a listed food's own name. Accepted names are printed.
- Seasonings (酱油, 蚝油, 海鲜酱, 苹果醋, 大蒜, 生姜, 白砂糖, 熟芝麻) do not count, because the prompt tells the model to skip them.
- An answer slower than 30 s (the app's limit) is saved as a failure instead of being asked, and paid for, again.
- No verdict below 10 fully weighed meals. A separate verdict for option B (foods right, grams wrong).
- HEIC is detected by content; photos are opened during `--check`; temporary copies are always removed.

Known limit: a meal with very few calories can show a huge relative error from a little oil. The median softens it.

## Change on 2026-12-24: no grams

The owner chose option B (the model names foods, the app fills in the usual portion, the user corrects it), so nothing is weighed any more. This replaces every mention of grams, calories and weighed meals above:

- `recognitionSchema` and `RecognizedItem` have no `grams`; a repeated food is listed once; the prompt does not ask for amounts.
- `answers.csv` is `photo,food`. `?name|other` gives a food the library lacks a second name.
- "Not in the list" is right only when the names share a character, closest names first. Before, 腌菜 was counted as right for 炒牛肉条.
- Gate: main foods right ≥ 80 % and median time ≤ 10 s, over at least 20 photos (`too_few_photos` below that). The verdict for option B is gone.

First results are in section 9 of the design. One run differs from the next by up to 10 points on 5 photos, so do not read much into a single run.
