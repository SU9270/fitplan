import { Stack } from 'expo-router';
import { tokens } from '../theme/tokens';

/** Pages pushed one over the other, without the system header (they have a `ScreenHeader`). */
export function PlainStack() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: tokens.color.background } }} />;
}
