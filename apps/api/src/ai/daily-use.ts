import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import type { mealPhotoUsage } from '../db/schema';

/** Requests per user and UTC day. */
type DailyUsage = typeof mealPhotoUsage;

const utcDay = (now: Date) => now.toISOString().slice(0, 10);

export async function remainingUses(db: Db, usage: DailyUsage, userId: string, perDay: number, now = new Date()): Promise<number> {
  const [row] = await db
    .select({ count: usage.count })
    .from(usage)
    .where(and(eq(usage.userId, userId), eq(usage.day, utcDay(now))));
  return Math.max(0, perDay - (row?.count ?? 0));
}

/**
 * Takes one of today's uses, before the model is asked: failed requests cost money too. One
 * statement, so requests at the same moment cannot pass the limit together. False = none left.
 */
export async function takeUse(db: Db, usage: DailyUsage, userId: string, perDay: number, now = new Date()): Promise<boolean> {
  const taken = await db
    .insert(usage)
    .values({ userId, day: utcDay(now), count: 1 })
    .onConflictDoUpdate({
      target: [usage.userId, usage.day],
      set: { count: sql`${usage.count} + 1` },
      setWhere: sql`${usage.count} < ${perDay}`,
    })
    .returning({ count: usage.count });
  return taken.length > 0;
}
