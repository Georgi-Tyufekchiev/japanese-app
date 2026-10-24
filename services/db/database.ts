import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import bundledDictionary from '@/assets/dict.db';
import bundledDictionaryVersion from '@/assets/dict-version.json';

import { copyLegacyProgressAsync } from './legacyImport';
import { runInTransactionAsync } from './transaction';
import { rebuildFlashcardMemory } from './flashcards';
import { USER_MIGRATIONS, USER_SCHEMA_VERSION } from './userSchema';
import { rebuildWritingMemory } from './writing';

/**
 * Two databases, one connection:
 *  - user.db  (main)  learner progress, lists, sentences, review log. Created and migrated by the app,
 *                     never overwritten.
 *  - dict.db  (dict)  read-only reference data built by scripts/seed-kanji.js. Replaced automatically
 *                     whenever assets/dict-version.json changes.
 * Table names don't collide, so queries use unqualified names across both.
 */
export const USER_DATABASE_NAME = 'user.db';
export const DICTIONARY_FILE_NAME = 'dict.db';
const DICTIONARY_VERSION_FILE = 'dict.version';
/** Stage 1 single-file database, migrated into user.db on first launch of this version. */
const LEGACY_DATABASE_NAME = 'kanji.db';
const SUPPORTED_DICTIONARY_SCHEMA = 7;

let databasePromise: Promise<SQLiteDatabase> | null = null;
let databaseInstance: SQLiteDatabase | null = null;

/** expo-sqlite's default directory on iOS: <documents>/SQLite. */
function sqliteDirectory(): Directory {
  return new Directory(Paths.document, 'SQLite');
}

/** SQLite needs a filesystem path for ATTACH, not a file:// URI. */
function filePath(file: File): string {
  return decodeURIComponent(file.uri.replace(/^file:\/\//, ''));
}

function deleteDatabaseFiles(directory: Directory, name: string): void {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    const file = new File(directory, `${name}${suffix}`);
    if (file.exists) file.delete();
  }
}

/**
 * Installs the bundled dictionary if it is missing or a different version than the installed one.
 * Copies to a temporary name first so an interrupted copy never leaves a truncated database behind.
 */
async function ensureDictionaryInstalledAsync(directory: Directory): Promise<File> {
  const target = new File(directory, DICTIONARY_FILE_NAME);
  const versionFile = new File(directory, DICTIONARY_VERSION_FILE);
  const installedVersion = versionFile.exists ? versionFile.textSync().trim() : null;
  if (target.exists && target.size > 0 && installedVersion === bundledDictionaryVersion.version) return target;

  const [asset] = await Asset.loadAsync(bundledDictionary);
  if (!asset?.localUri) throw new Error('Bundled dictionary could not be loaded from assets.');

  const partial = new File(directory, `${DICTIONARY_FILE_NAME}.partial`);
  if (partial.exists) partial.delete();
  await new File(asset.localUri).copy(partial);
  deleteDatabaseFiles(directory, DICTIONARY_FILE_NAME);
  partial.rename(DICTIONARY_FILE_NAME);

  versionFile.create({ overwrite: true });
  await versionFile.write(bundledDictionaryVersion.version);
  return new File(directory, DICTIONARY_FILE_NAME);
}

async function migrateUserDatabaseAsync(db: SQLiteDatabase): Promise<void> {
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

/** Moves progress out of the Stage 1 kanji.db (which mixed dictionary and user data), then deletes it. */
async function importLegacyDatabaseAsync(db: SQLiteDatabase, directory: Directory): Promise<void> {
  const legacy = new File(directory, LEGACY_DATABASE_NAME);
  if (!legacy.exists) return;

  await db.runAsync('ATTACH DATABASE ? AS legacy', filePath(legacy));
  try {
    await copyLegacyProgressAsync(db);
  } finally {
    await db.execAsync('DETACH DATABASE legacy');
  }
  deleteDatabaseFiles(directory, LEGACY_DATABASE_NAME);
}

async function initializeAsync(): Promise<SQLiteDatabase> {
  const directory = sqliteDirectory();
  if (!directory.exists) directory.create({ intermediates: true, idempotent: true });
  const dictionary = await ensureDictionaryInstalledAsync(directory);

  const db = await openDatabaseAsync(USER_DATABASE_NAME);
  try {
    await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    await migrateUserDatabaseAsync(db);
    await importLegacyDatabaseAsync(db, directory);

    await db.runAsync('ATTACH DATABASE ? AS dict', filePath(dictionary));
    const dictSchema = await db.getFirstAsync<{ user_version: number }>('PRAGMA dict.user_version');
    if (dictSchema?.user_version !== SUPPORTED_DICTIONARY_SCHEMA) {
      throw new Error(
        `Dictionary schema v${dictSchema?.user_version ?? 0} is not supported ` +
          `(expected v${SUPPORTED_DICTIONARY_SCHEMA}). Run \`npm run db:build\`.`,
      );
    }
  } catch (error) {
    await db.closeAsync(); // so a retry starts from a clean connection
    throw error;
  }

  databaseInstance = db;
  // Cards from before FSRS get their memory from their review history (once; never blocks opening).
  await rebuildFlashcardMemory().catch(() => undefined);
  await rebuildWritingMemory().catch(() => undefined);
  return db;
}

/** Opens both databases (installing/updating the dictionary as needed). Safe to call repeatedly. */
export function openKanjiDatabaseAsync(): Promise<SQLiteDatabase> {
  databasePromise ??= initializeAsync().catch((error: unknown) => {
    databasePromise = null; // allow a retry
    throw error;
  });
  return databasePromise;
}

/** The open database. Only valid after DatabaseProvider has finished loading. */
export function getDatabase(): SQLiteDatabase {
  if (!databaseInstance) throw new Error('Database accessed before DatabaseProvider finished opening it.');
  return databaseInstance;
}
