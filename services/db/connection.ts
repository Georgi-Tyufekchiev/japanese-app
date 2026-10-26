import type { Database } from './dbTypes';

/**
 * The open database, set by whoever opened it: database.ts on the phone (expo-sqlite, after DatabaseProvider
 * opened it), Onigi Reader's worker on the PC. services/db only reads it here, so it runs on either.
 */
let instance: Database | null = null;

export function setDatabase(db: Database | null): void {
  instance = db;
}

/** The open database. Only valid after it has been opened. */
export function getDatabase(): Database {
  if (!instance) throw new Error('Database accessed before DatabaseProvider finished opening it.');
  return instance;
}
