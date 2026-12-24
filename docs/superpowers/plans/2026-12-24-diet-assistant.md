# Diet Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task by task. Commit steps are left out on purpose: the owner asks for every commit himself.

**Goal:** A fourth tab where users chat with an AI that suggests meals from our food library as cards, and explains how to use the app.

**Architecture:** One question is one `POST /api/assistant/messages`. The Worker filters the food list by the user's allergies, builds the prompt, asks DeepSeek for JSON, checks the answer and fills in foods from the database. The app keeps the conversation in component state and logs a card through the review page of photo logging.

**Tech Stack:** Hono, D1 + Drizzle, `@anthropic-ai/sdk` pointed at DeepSeek; Expo SDK 58. No new packages.

**Spec:** `docs/superpowers/specs/2026-12-24-diet-assistant-design.md` (approved by the owner on 2026-12-24)

## Global Constraints

- Migration `0010`: new tables and `ADD COLUMN` only.
- At most 100 bound parameters per D1 statement.
- Logs hold model, duration, token usage and result kind only.
- The AI never writes data and never produces nutrition numbers.
- All texts in `zh.ts` and `en.ts` with the same keys; requests through `lib/request.ts`; colors and sizes from `tokens.ts`; yellow fill only for the main button of a page.
- Neutral wording: no 「超标」, no 「推荐吃 / 不推荐吃」 labels, no 「营养师」 as a name for the assistant.
- Code comments in English. Nothing is committed until the owner asks.

## Decisions the spec left open

- **Labels** (`contains` column, `|`-separated): `peanut tree_nut milk egg fish shellfish soy wheat sesame pork beef`, or alone `none` / `unsure`. Labels plus `unsure` may be combined (`wheat|unsure`: surely wheat, the rest unknown); `unsure` anywhere hides the food from everyone with an allergy.
- **Files Node runs** (`assistant:eval`) import with `.ts` and never import `@fitplan/core` or `@fitplan/validators` (their inner imports have no extension).
- **Codes** are numbered on the full list, then the user's foods are filtered, so a food has the same code for everyone.
- **The user's situation** is the last part of the system prompt; earlier answers go back to the model as `{"text": …}` JSON, so it keeps answering in JSON.
- **Current meal** is the `meal` the app sends (`mealAt(now)`): with it, or with dinner logged, the levels are sent.
- **No profile** counts as `helpOnly` (we do not know the health answers).
- **Conversation** lives in the tab's component state: tabs stay mounted, and the route guard unmounts them on sign-out, which clears it. Saving other restrictions clears it too.
- **Cancel** ignores the late answer, like the photo page.

## Files

| File | Job |
|---|---|
| `apps/api/src/foods/contains.ts` | label names, `parseContains`, `hides(contains, restrictions)` |
| `apps/api/src/foods/review-food.ts` | `ReviewFood`, `loadReviewFoods(db, userId, ids)` (moved out of `meal-photo-service.ts`) |
| `apps/api/src/ai/deepseek.ts`, `ai/ask-json.ts`, `ai/daily-use.ts` | shared by photos and assistant: settings, one request → JSON, daily counter |
| `apps/api/src/assistant/food-rules.ts` | which foods a user may be offered; words that must not be in a card title |
| `apps/api/src/assistant/guide.ts`, `prompt.ts`, `answer.ts`, `ask.ts` | app guide, prompt, checking the answer, the request |
| `apps/api/src/assistant/assistant-service.ts`, `routes/assistant.ts` | consent, restrictions, situation, endpoints |
| `packages/validators/src/assistant.ts` | limits, consent version, input schemas |
| `apps/mobile/src/assistant/` | `chat.ts` (state), `faq.ts`, `api.ts` |
| `apps/mobile/src/components/` | `consent-page.tsx` (from `photo-consent.tsx`), `meal-review.tsx` (from `photo.tsx`), `restrictions-form.tsx`, `chat-answer.tsx`, `chat-input.tsx` |
| `apps/mobile/src/app/(tabs)/assistant.tsx`, `app/food/meal.tsx`, `app/restrictions.tsx` | the tab, a card's review page, changing restrictions from Me |

## Tasks (each: failing test → code → green)

### 1. Food data: usual portions and labels

- `usda-zh.csv` and `cn-foods.csv` get `usual_portion` and `contains` for every row. `parseZhNames` / `parseCnFoods` read them and throw on an unknown label, on `none` with others, and on a blank `contains`.
- `buildUsdaImport`: the usual portion gets `sortOrder` −1; an unmatched label goes to `unmatchedUsualPortions`, and `food:import` stops on it, like `unmatchedSuggestPortions`. A food without portions in USDA has a blank `usual_portion`; the import reports a food that has portions but no `usual_portion`.
- Migration `0010` (all of it): `foods.contains`, `assistant_consents`, `assistant_usage`, `food_restrictions (user_id PK, allergens, avoid, avoid_text, updated_at)`.
- Labels: single foods by what they are; anything else `unsure` unless its ingredients were looked up. A second agent labels the same list without seeing the first; a difference becomes `unsure`.
- Tests: parsing and its errors; the usual portion comes first after the import and after a second one; `contains` is written and updated; every shipped row is labelled.
- Check: run `food:import`, then list every named food's first portion with its calories and read the list.

### 2. Shared parts

- `askForJson(client, body, timeoutMs): Promise<{kind: 'ok'; json: unknown; usage} | {kind: 'failed'; reason: 'refused' | 'cut_off' | 'bad_output' | 'too_slow'; usage}>`; `recognizeMeal` uses it. `ReviewFood` and the daily counter move as listed above.
- Tests: the photo tests stay green unchanged, apart from import paths.

### 3. Rules, prompt and answer (pure)

- `allowedFoods(foods, restrictions)`: spec section 6. The user's own words: split at `、，,；;` and spaces, leading 「不吃 / 不能吃 / 不要」 and trailing 「过敏」 dropped, matched in the Chinese name and the aliases, case ignored.
- `assistantRequest({model, effort, options, situation, locale, messages})` and `cleanAnswer(raw, options, restrictions): {text, sets, foods, page} | null`.
- `cleanAnswer` drops sentences with a number (digits or Chinese numerals) next to an energy or weight unit; `text` at most 600 characters, cut at a sentence; at most 2 sets of 1–8 different foods, titles at most 20 characters and `null` when they name something the user avoids; at most 5 foods; `null` when nothing is left.
- Tests: peanut allergy hides `peanut`, `unsure` and unlabelled foods; pork hides only `pork`; no restriction hides nothing; 「不吃芒果、香菜」 hides 芒果; codes stay the same for everyone; 「大约 300 千卡」, 「三百克」 and 「30 g protein」 are dropped while 「点千卡可以改份量」 and 「巧克力」 stay; unknown codes, strings as codes, a wrong `meal` or `page`; levels missing from the prompt when they are null.

### 4. Service and endpoints

- `gapLevels(target, eaten): Record<keyof MacroTargets, 'enough' | 'short' | 'very_short'>` in core, `VERY_SHORT_SHARE = 0.5` in `constants.ts`.
- Validators: `ASSISTANT_CONSENT_VERSION = 'deepseek-assistant-2026-12-24'`, `ASSISTANT_MESSAGES_PER_DAY = 30`, `MAX_QUESTION_LENGTH = 500`, `MAX_CHAT_MESSAGES = 10`, `MAX_AVOID_TEXT_LENGTH = 100`, `ALLERGENS`, `AVOID_MEATS`, `assistantConsentInputSchema`, `foodRestrictionsSchema`, `assistantMessagesInputSchema`.
- Endpoints and the order of checks as in spec section 9. Codes: 503 `unavailable`, 403 `consent_required` / `help_only` / `assistant_consent_required` / `restrictions_required`, 400, 429 `daily_limit`, 502 `model_error`, 504 `too_slow`, 502 `no_answer` for an answer that is empty after checking.
- Tests: nothing is sent to the model in each refused case; two requests at once cannot pass the limit; the body sent holds the situation but no email, nickname, weight, calories or grams; no levels before dinner; withdrawing deletes the restrictions; the log holds no text.

### 5. `assistant:eval`

- `apps/api/scripts/eval-assistant.ts` with 30 fixed questions in `scripts/assistant-eval/questions.ts`; same request and checks as the app; prints every answer, the automatic checks (forbidden foods, numbers, no advice where none may be given), times and cost.
- Gate: spec section 10. The owner reads the ten 「吃什么」 answers.

### 6. Review page for cards

- `MealReview({ items, date, meal, hint })` out of `photo.tsx`; `app/food/meal.tsx` shows it for `setCurrentMeal(foods)`.
- Tests: the photo tests stay green; the hand-over is empty after the page is left.

### 7. The tab

- `chat.ts`: `ask`, `settle`, `cancel`, `retry`, `messagesFor(exchanges, question)` (last 10, only answered questions, cards named in the text). `faq.ts`: the 8 questions with their page.
- The tab shows, in this order: loading or error; help only (FAQ and the reason); not agreed (FAQ and 「开启聊天」, first the consent page, then restrictions); chat.
- Tests: `chat.ts`, every `page` has a route, keys of both languages.

### 8. Settings and other texts

- Me: switch and 「过敏和忌口」 row. Onboarding subtitle: 「勾选后方案会更保守，也不会开放和 AI 聊天」.

### 9. Verify and document

- All tests and type checks, `expo export`, a pass in the simulator with the real model, an independent review of the whole diff.
- `CLAUDE.md`, `README.md`, `.dev.vars.example` where needed, and the sentences that still announce 灵感库.

## Changed while building

- `cn-foods.csv` only got the `contains` column. Its food has one portion, so there is nothing to choose a usual portion from.
- The guides describe the check page button by button: with a vaguer text the model made up a meal choice and a "save" button there.
- The chat input is a new field after each question. Clearing it was not enough: a Chinese keyboard puts an unfinished word back when it closes.

- After the independent review: typed foods are read by `assistant/avoid-text.ts` (allergen words, vegetarian, singular and plural) instead of by name only; the number check also catches "两百卡", "100-calorie" and "calories under 1500"; the evaluation no longer uses the server's own check; the three notices of section 6 of the design were missing and are in.
- The allergy page became a deck of cards the same day (section 4 of the design). `assistant/allergy-cards.ts` holds the logic without any UI (which card, the answers, what a swipe means), `components/allergy-deck.tsx` the gestures and the animation (`PanResponder` and `Animated` from React Native, no new package), `components/restrictions-form.tsx` the result page and saving. An answer counts when the finger lifts, not when the card has left the screen; otherwise a quick 「剩下的都能吃」 would drop it.
- An answer that loses its advice to see a doctor because the sentence had a number in it gets a fixed sentence instead.

## Review Focus

- Restrictions changed in Me while a conversation with old cards is open: the conversation is cleared.
- The model answers with codes as strings, a missing field, or text around the JSON: still usable.
- A question sent twice by double tap: one request.
- A card opened after midnight: logged for the day on which the button is tapped.
- Leaving the review page and opening another card: the second card's foods, not the first's.
