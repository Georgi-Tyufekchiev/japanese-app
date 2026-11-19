import type { ClipDirectory } from '../clipStore';

export type FakeDirectory = ClipDirectory & { files: Map<string, { bytes: Uint8Array; lastModified: number }>; clock: { now: number } };

/** A directory in memory, with the parts of a handle the clip store uses. */
export function fakeDirectory(): FakeDirectory {
  const files = new Map<string, { bytes: Uint8Array; lastModified: number }>();
  const clock = { now: 1000 };
  return {
    files,
    clock,
    async *values() {
      for (const name of files.keys()) yield { kind: 'file', name };
      yield { kind: 'directory', name: 'other' };
    },
    async getFileHandle(name, options) {
      if (!files.has(name) && !options?.create) throw new Error('NotFoundError');
      return {
        async getFile() {
          const f = files.get(name)!;
          return { lastModified: f.lastModified, size: f.bytes.length, arrayBuffer: async () => f.bytes.slice().buffer };
        },
        async createWritable() {
          return {
            async write(data: Uint8Array) {
              files.set(name, { bytes: data.slice(), lastModified: clock.now });
            },
            async close() {},
          };
        },
      };
    },
    async removeEntry(name) {
      if (!files.delete(name)) throw new Error('NotFoundError');
    },
  };
}
