import type { ReviewFood } from '../diary/api-types';
import type { Photo } from './capture';

// What one screen of this flow leaves for the next. Route params are strings, too small for a photo.

let photo: Photo | null = null;

/** The photo the review page works on; null once that page is left. */
export const currentPhoto = (): Photo | null => photo;
export function setCurrentPhoto(next: Photo | null): void {
  photo = next;
}

let meal: readonly ReviewFood[] | null = null;

/** The foods of the assistant's card that the review page works on. */
export const currentMeal = (): readonly ReviewFood[] | null => meal;
export function setCurrentMeal(foods: readonly ReviewFood[]): void {
  meal = foods;
}
/** The page that showed `foods` is gone. Another card may have been opened by then: that one stays. */
export function forgetMeal(foods: readonly ReviewFood[]): void {
  if (meal === foods) meal = null;
}

let receive: ((food: ReviewFood) => void) | null = null;

/** Ask the search page (opened with `pick`) for one food. Going back without one calls nothing. */
export function requestFood(onPick: (food: ReviewFood) => void): void {
  receive = onPick;
}
/** The page that asked is gone, so do not keep it in memory. */
export function forgetFoodRequest(): void {
  receive = null;
}
/**
 * Hand `food` to the review page. False when the user has left `page` while the food was loading:
 * nothing is handed over then, and the caller must not navigate, or it would close another page.
 */
export function deliverFood(food: ReviewFood, page: { isFocused: () => boolean }): boolean {
  if (!page.isFocused()) return false;
  receive?.(food);
  receive = null;
  return true;
}
