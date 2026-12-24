import { and, isNotNull, ne } from 'drizzle-orm';
import type { Db } from '../db/client';
import { foods } from '../db/schema';

/** The shared foods an AI may be told about. Users' own foods stay here. */
export async function loadListedFoods(db: Db) {
  const rows = await db
    .select({ id: foods.id, nameZh: foods.nameZh, category: foods.category, aliases: foods.aliases, contains: foods.contains })
    .from(foods)
    .where(and(ne(foods.source, 'custom'), isNotNull(foods.nameZh), isNotNull(foods.kcal)));
  return rows.flatMap(({ nameZh, ...row }) => (nameZh === null ? [] : [{ ...row, nameZh }]));
}
