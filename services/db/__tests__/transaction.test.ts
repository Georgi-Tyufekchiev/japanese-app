import { runInTransactionAsync } from '../transaction';

function fakeDatabase() {
  const log: string[] = [];
  return { log, execAsync: async (sql: string) => void log.push(sql) };
}

describe('runInTransactionAsync', () => {
  it('commits and returns the task result', async () => {
    const db = fakeDatabase();
    await expect(runInTransactionAsync(db, async () => 42)).resolves.toBe(42);
    expect(db.log).toEqual(['BEGIN IMMEDIATE', 'COMMIT']);
  });

  it('rolls back and rethrows the original error', async () => {
    const db = fakeDatabase();
    await expect(
      runInTransactionAsync(db, async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect(db.log).toEqual(['BEGIN IMMEDIATE', 'ROLLBACK']);
  });

  it('runs concurrent transactions one after another', async () => {
    const db = fakeDatabase();
    const step = (name: string) => async () => {
      db.log.push(`${name} start`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      db.log.push(`${name} end`);
    };
    await Promise.all([runInTransactionAsync(db, step('a')), runInTransactionAsync(db, step('b'))]);
    expect(db.log).toEqual([
      'BEGIN IMMEDIATE', 'a start', 'a end', 'COMMIT',
      'BEGIN IMMEDIATE', 'b start', 'b end', 'COMMIT',
    ]);
  });
});
