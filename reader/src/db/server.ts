import type { SqlEngine } from './engine';
import { checkSqlRequest, type Response } from './protocol';

/** What a connected client may do (docs/pc-reader.md 10.3): extension pages get `sql`; content scripts never will. */
export interface ClientRights {
  sql: boolean;
}

export interface SqlServer {
  connect(client: string, rights: ClientRights): void;
  /** Answers one message from `client`; waits while another client's transaction is open. */
  handle(client: string, message: unknown): Promise<Response>;
  /** A client went away: its open transaction, if any, is rolled back so nobody waits on it forever. */
  disconnect(client: string): void;
}

/**
 * The `sql` level of the worker's RPC (pc-reader.md 6.3). `runInTransactionAsync` (services/db/transaction.ts)
 * only queues transactions within one page, so the server treats an open transaction as a lock: the client that
 * began it owns the connection, and other clients' statements wait until SQLite is back in autocommit mode
 * (COMMIT, ROLLBACK, or an error that ended it).
 */
export function createSqlServer(engine: SqlEngine): SqlServer {
  const clients = new Map<string, ClientRights>();
  let owner: string | null = null;
  let waiting: (() => void)[] = [];

  const release = () => {
    owner = null;
    const wake = waiting;
    waiting = [];
    for (const resume of wake) resume();
  };

  async function handle(client: string, message: unknown): Promise<Response> {
    const id = typeof (message as { id?: unknown })?.id === 'number' ? (message as { id: number }).id : -1;
    let request;
    try {
      if (!clients.get(client)?.sql) throw new Error('This client may not use SQL.');
      request = checkSqlRequest(message);
    } catch (error) {
      return { id, ok: false, error: errorText(error) };
    }
    while (owner !== null && owner !== client) await new Promise<void>((resume) => waiting.push(resume));

    let response: Response;
    try {
      const { op, sql, params } = request;
      const value =
        op === 'all'
          ? engine.all(sql, params)
          : op === 'first'
            ? engine.first(sql, params)
            : op === 'run'
              ? engine.run(sql, params)
              : engine.exec(sql);
      response = { id, ok: true, value: value ?? null };
    } catch (error) {
      response = { id, ok: false, error: errorText(error) };
    }
    if (engine.inTransaction()) owner = client;
    else if (owner === client) release();
    return response;
  }

  return {
    connect: (client, rights) => {
      clients.set(client, rights);
    },
    handle,
    disconnect: (client) => {
      clients.delete(client);
      if (owner !== client) return;
      try {
        engine.exec('ROLLBACK');
      } catch {
        // Already rolled back by SQLite.
      }
      release();
    },
  };
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
