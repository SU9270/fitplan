import type { InferResponseType } from 'hono/client';
import type { api } from '../lib/api';

/** Response shapes, inferred from the API routes so they cannot drift from the server. */
export type FoodSummary = InferResponseType<typeof api.api.foods.$get, 200>['foods'][number];
export type FoodDetail = InferResponseType<(typeof api.api.foods)[':id']['$get'], 200>['food'];
export type FavoriteFood = InferResponseType<typeof api.api.foods.favorites.$get, 200>['foods'][number];
export type DiaryDay = InferResponseType<typeof api.api.diary.$get, 200>;
export type DiaryEntry = DiaryDay['entries'][number];
export type RecentFoods = InferResponseType<typeof api.api.diary.recent.$get, 200>;
export type RecentFood = RecentFoods['recent'][number];
/** A food recognised in a photo: its name, and the food itself with portions and usual amount (null: not in the library). */
export type MealPhotoItem = InferResponseType<(typeof api.api)['meal-photos']['recognize']['$post'], 200>['items'][number];
/** What the review page needs of a food; `FoodDetail` has it too. */
export type ReviewFood = NonNullable<MealPhotoItem['food']>;
export type PhotoStatus = InferResponseType<(typeof api.api)['meal-photos']['status']['$get'], 200>;
export type AssistantStatus = InferResponseType<typeof api.api.assistant.status.$get, 200>;
/** `answer` null: the model gave nothing usable. */
export type AssistantReply = InferResponseType<typeof api.api.assistant.messages.$post, 200>;
export type MealTemplate = InferResponseType<(typeof api.api)['meal-templates']['$get'], 200>['templates'][number];
