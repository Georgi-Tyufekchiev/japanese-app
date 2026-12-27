/** Resolve the native module only inside the optional measurement or export. */
export function learningStorage() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('expo-sqlite/kv-store') as typeof import('expo-sqlite/kv-store')).default;
}
