import { describe, expect, it, vi } from 'vitest';

type Port = { name: string; onDisconnect: { addListener(f: () => void): void }; disconnect(): void };
const listeners: ((port: Port) => void)[] = [];

vi.mock('wxt/browser', () => ({
  browser: {
    runtime: {
      onConnect: { addListener: (f: (port: Port) => void) => listeners.push(f) },
      connect: ({ name }: { name: string }) => {
        const gone: (() => void)[] = [];
        const port: Port = { name, onDisconnect: { addListener: (f) => gone.push(f) }, disconnect: () => gone.forEach((f) => f()) };
        listeners.forEach((f) => f(port));
        return port;
      },
    },
  },
}));

const { betweenSessions, countLinkHolds, holdLinkSync } = await import('../hold');
countLinkHolds();
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('reading this PC’s data for a sync', () => {
  it('waits for an open review session, saying so, and reads after it', async () => {
    const release = holdLinkSync();
    let data = 'with a review not yet undone';
    const waiting = vi.fn();
    let sent: string | null = null;
    void betweenSessions(async () => data, waiting).then((value) => (sent = value));
    await settle();
    expect(sent).toBeNull();
    expect(waiting).toHaveBeenCalled();
    data = 'undone';
    release();
    await settle();
    expect(sent).toBe('undone');
  });

  it('reads again when a session opened while it was reading', async () => {
    let reads = 0;
    let release = () => {};
    const sent = betweenSessions(async () => {
      reads += 1;
      if (reads === 1) release = holdLinkSync();
      return reads;
    });
    await settle();
    release();
    expect(await sent).toBe(2);
  });
});
