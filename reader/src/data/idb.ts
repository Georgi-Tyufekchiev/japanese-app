/**
 * The two small IndexedDB helpers every store of handles uses (the local player's folders, the backup folder): open a
 * database with one object store, and wait for a request.
 */

/** Opens `name` (version 1), creating its one object store the first time. */
export function openDb(name: string, store: string, options: IDBObjectStoreParameters): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(store, options);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** The result of a request, once it is done. */
export const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
