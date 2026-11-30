import type { Database } from './dbTypes';
import { runInTransactionAsync } from './transaction';
import { USER_MIGRATIONS, USER_SCHEMA_VERSION } from './userSchema';

/**
 * Preparing a freshly opened connection, the same for every opener: database.ts on the phone and Onigi
 * Reader's worker on the PC (docs/pc-reader.md 6.2).
 */

/** The dictionary schema this code reads (`PRAGMA user_version` of dict.db). Bump it with the ETL's. */
export const SUPPORTED_DICTIONARY_SCHEMA = 10;

/** Brings user.db (the `main` schema) up to USER_SCHEMA_VERSION, one migration per transaction. */
export async function migrateUserDatabaseAsync(db: Database): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA main.user_version');
  let version = row?.user_version ?? 0;
  if (version > USER_SCHEMA_VERSION) {
    throw new Error(`User data schema v${version} is newer than this app supports (v${USER_SCHEMA_VERSION}).`);
  }
  while (version < USER_SCHEMA_VERSION) {
    const sql = USER_MIGRATIONS[version];
    const next = version + 1;
    await runInTransactionAsync(db, async (txn) => {
      await txn.execAsync(sql);
      await txn.execAsync(`PRAGMA main.user_version = ${next}`);
    });
    version = next;
  }
}

/** Refuses a dictionary (attached as `dict`) built for another schema. */
export async function checkDictionarySchemaAsync(db: Database): Promise<void> {
  const dictSchema = await db.getFirstAsync<{ user_version: number }>('PRAGMA dict.user_version');
  if (dictSchema?.user_version !== SUPPORTED_DICTIONARY_SCHEMA) {
    throw new Error(
      `Dictionary schema v${dictSchema?.user_version ?? 0} is not supported ` +
        `(expected v${SUPPORTED_DICTIONARY_SCHEMA}). Run \`npm run db:build\`.`,
    );
  }
}
