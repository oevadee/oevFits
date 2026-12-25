export type SqlValue = string | number | null;

/** The part of expo-sqlite's database we use. Tests implement it with node:sqlite. */
export interface SqlDb {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: SqlValue[]): Promise<{ changes: number }>;
  getFirstAsync<T>(sql: string, params: SqlValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params: SqlValue[]): Promise<T[]>;
}

export interface Db extends SqlDb {
  /**
   * Runs `task` in one transaction and rolls back when it throws.
   * Inside, use only `tx`: waiting for a call on the outer database would never end.
   */
  transaction<T>(task: (tx: SqlDb) => Promise<T>): Promise<T>;
}

/** Runs one call at a time, so that no other query can slip into an open transaction. */
export function serialize(db: SqlDb): Db {
  let last: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
    const result = last.then(task);
    last = result.catch(() => {});
    return result;
  };
  return {
    execAsync: (sql) => enqueue(() => db.execAsync(sql)),
    runAsync: (sql, params) => enqueue(() => db.runAsync(sql, params)),
    getFirstAsync: <T>(sql: string, params: SqlValue[]) =>
      enqueue(() => db.getFirstAsync<T>(sql, params)),
    getAllAsync: <T>(sql: string, params: SqlValue[]) =>
      enqueue(() => db.getAllAsync<T>(sql, params)),
    transaction: (task) =>
      enqueue(async () => {
        await db.execAsync('BEGIN IMMEDIATE');
        try {
          const result = await task(db);
          await db.execAsync('COMMIT');
          return result;
        } catch (error) {
          await db.execAsync('ROLLBACK').catch(() => {});
          throw error;
        }
      }),
  };
}
