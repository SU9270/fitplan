import { desc, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import type { photoConsents } from '../db/schema';

/** Consent to send something to an AI company; every decision is kept, the latest counts. */
type ConsentLog = typeof photoConsents;

export async function recordConsent(
  db: Db,
  log: ConsentLog,
  userId: string,
  input: { version: string; granted: boolean },
  now = new Date(),
): Promise<void> {
  await db.insert(log).values({ id: crypto.randomUUID(), userId, ...input, createdAt: now.toISOString() });
}

/** Only for the current text, which names the company and what it gets. */
export async function hasConsent(db: Db, log: ConsentLog, userId: string, currentVersion: string): Promise<boolean> {
  const [row] = await db
    .select({ granted: log.granted, version: log.version })
    .from(log)
    .where(eq(log.userId, userId))
    .orderBy(desc(log.createdAt), desc(sql`rowid`))
    .limit(1);
  return row?.granted === true && row.version === currentVersion;
}
