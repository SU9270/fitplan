# Photo Logging, Steps 2 and 3 (API and App) Implementation Plan

**Goal:** Take or choose a meal photo, check the recognised foods, and log them all in one tap.

**Architecture:** The Worker recognises the photo with the code measured in step 1 (`src/meal-photos/`), fills in each food's usual amount from the database and returns them; nothing is saved until the app sends the checked list to `POST /api/diary/entries/batch`. The app keeps the photo in memory only.

**Tech Stack:** Hono, D1 + Drizzle, `@anthropic-ai/sdk` pointed at DeepSeek; Expo SDK 58 with `expo-image-picker`, `expo-image-manipulator`, `expo-file-system`.

**Spec:** `docs/superpowers/specs/2026-12-23-photo-logging-design.md`

The owner decided on 2026-12-24 to go on with 5 photos instead of 20. The gate of step 1 (80 % of the foods right) was not reached (75 % on average), so the review page has to make corrections easy.

## Decisions the spec left open

- **Provider:** DeepSeek, the only one measured and the one the owner has a key for. The model is a Worker variable (`MEAL_PHOTO_MODEL`). Another company needs new consent text anyway, so it is a code change.
- **Consent version** is `PHOTO_CONSENT_VERSION` in `packages/validators`. An older version counts as no consent, and agreeing to one is refused with 409 (the app says to update); withdrawing works with any version. `photo_consents` has no `kind` column: it would only ever hold one value.
- **`usual`** (last logged amount → first portion × 1, skipping USDA's "1 fl oz" → 100 g) is computed in `foods/usual-amount.ts` and used by favorites, `GET /api/foods/:id` and `recognize`, so a food picked by hand starts like a recognised one. `recognize` also returns the portions, so changing the unit needs no request.
- **Batch errors** are 400 with a field path (`items.2.foodId`), also for a food that is gone.
- **Unusable answers** (refused, cut off, bad output) return an empty list; too slow is 504, an API error 502, the daily limit 429, no key 503.
- **Photo in memory:** the picker's and the resizer's files are deleted as soon as the JPEG is encoded; the review page shows the same bytes.
- **Picking a food** hands it over through a module variable, like `diary/entry-store.ts`.

## Global Constraints

- New tables only (migration `0009`); no change to existing tables.
- At most 100 bound parameters per D1 statement.
- Logs hold duration, token usage and result kind only: no photo, food names or model text.
- All texts in `zh.ts` and `en.ts`; requests through `lib/request.ts`; colors and sizes from `tokens.ts`.
- Nothing is committed until the owner asks.

## Tasks (each: failing test → code → green)

1. **Batch logging.** `diaryBatchInputSchema`, `MAX_BATCH_ITEMS = 20`; `addDiaryEntries` in `diary-service.ts`; `POST /api/diary/entries/batch` → `201 {added}`. Tests: 20 items in order with snapshots, another user's food / a foreign portion / too many grams save nothing, 0 and 21 items refused, consent needed. Cooking oils stay out of `/recent`.
2. **Usual amount.** `usualAmounts(db, userId, foodIds)` moved out of `favorite-service.ts`; `usual` on `GET /api/foods/:id`.
3. **Photo endpoints.** Migration `0009` (`photo_consents`, `meal_photo_usage`); `GET /status`, `POST /consent`, `POST /recognize`. Tests: no request to the model without sign-in, either consent, a JPEG, a small enough body, a key, or a use left; concurrent requests cannot pass the limit; failures map as above; the request holds nothing about the user.
4. **App logic.** `photo/review.ts` (rows, replace, remove, add, amounts, total, batch body), `photo/size.ts`, `limit` (429) and `slow` (504) in `lib/request.ts`. Tests for each.
5. **App screens.** Buttons and consent on the search page, the review page, pick mode in search and custom food, the switch in Me.
6. **Verify.** All tests, `expo export`, and one pass in the iOS simulator with a photo from the library. The camera needs a real phone.

## Review Focus

- Saving twice by double tap: one batch only (in-flight guard).
- Leaving while the model is still working: the late answer changes nothing.
- A row being edited to an empty or zero amount: cannot be saved, and says so.
- All foods unmatched: the save button is off.
- Consent withdrawn or version changed while the page is open: says what to do.

Found by an independent review on 2026-12-24, and fixed:

- Picking a food on a slow connection and going back before it arrived closed the review page, with all corrections. `deliverFood` now does nothing unless the pick page is still focused.
- Rows could be edited while they were being saved, so the screen and the log differed. They are locked while saving.
- An amount over the limit was called "not a number"; a broken answer left the spinner on for good.
- The SDK's own retry is off: one photo is one paid request, as the daily limit counts it.

Left as is: one malformed item makes the whole answer unusable (not seen in any answer so far).
