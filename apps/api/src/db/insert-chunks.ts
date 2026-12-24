/** D1 rejects a statement with more bound parameters than this ("too many SQL variables"). */
export const D1_MAX_BOUND_PARAMETERS = 100;

/**
 * Splits rows into consecutive groups that each fit in one multi-row insert: every value of
 * every row is a bound parameter. Run the inserts in one `db.batch` so all rows are written or
 * none.
 */
export function insertChunks<T extends object>(rows: readonly T[]): T[][] {
  const columns = Math.max(1, ...rows.map((row) => Object.keys(row).length));
  const size = Math.max(1, Math.floor(D1_MAX_BOUND_PARAMETERS / columns));
  const chunks: T[][] = [];
  for (let i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
  return chunks;
}
