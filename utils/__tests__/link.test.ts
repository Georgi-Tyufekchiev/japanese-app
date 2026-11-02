import {
  HandshakeGuard,
  isPrivateAddress,
  isPrivateHost,
  LinkError,
  LinkSession,
  MAX_FRAME_BYTES,
  newPairingSecret,
  normalizePairingSecret,
  PAUSE_MS,
} from '../link';

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const SECRET = 'ABCD-EFGH-JKLM-NP23';

/** Runs the handshake; returns both sides ready. */
function pair(pcSecret = SECRET, phoneSecret = SECRET) {
  const pc = new LinkSession('pc', pcSecret, random);
  const phone = new LinkSession('phone', phoneSecret, random);
  const challenge = phone.receive(pc.hello()).reply!;
  const pcProof = pc.receive(challenge).reply!;
  const phoneProof = phone.receive(pcProof).reply!;
  expect(pc.receive(phoneProof)).toEqual({});
  return { pc, phone };
}

const kindOf = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof LinkError ? e.kind : 'other';
  }
  return 'none';
};

describe('pairing secret', () => {
  it('is 16 characters in four groups, from an alphabet without lookalikes', () => {
    const secret = newPairingSecret(random);
    expect(secret).toMatch(/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/);
    expect(normalizePairingSecret(secret)).toBe(secret);
  });

  it('accepts it typed loosely and refuses anything else', () => {
    expect(normalizePairingSecret(' abcd efgh-jklm np23 ')).toBe(SECRET);
    expect(normalizePairingSecret('ABCD-EFGH-JKLM-NP2')).toBeNull();
    expect(normalizePairingSecret('ABCD-EFGH-JKLM-NP20')).toBeNull(); // 0 is not in the alphabet
    expect(normalizePairingSecret('KANJI-1234')).toBeNull();
  });
});

describe('isPrivateHost', () => {
  it('allows the home network only', () => {
    for (const host of ['192.168.1.23', '10.0.0.5', '172.16.0.1', '172.31.255.255', 'iPhone.local', 'my-ipad.local']) {
      expect(isPrivateHost(host)).toBe(true);
    }
    for (const host of ['8.8.8.8', '172.32.0.1', '127.0.0.1', 'example.com', '192.168.1', '192.168.1.300', 'local']) {
      expect(isPrivateHost(host)).toBe(false);
    }
  });
});

describe('isPrivateAddress', () => {
  it('accepts connections from the home network only', () => {
    for (const ip of ['192.168.1.5', '::ffff:10.0.0.2', 'fe80::1c2b:3a%en0', 'fd12:3456::1']) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
    for (const ip of ['8.8.8.8', '::ffff:8.8.8.8', '2001:db8::1', 'printer.local', '']) {
      expect(isPrivateAddress(ip)).toBe(false);
    }
  });
});

describe('LinkSession', () => {
  it('carries messages both ways once both know the secret', () => {
    const { pc, phone } = pair();
    expect(pc.ready && phone.ready).toBe(true);
    expect(phone.receive(pc.seal('snapshot 日本語')).message).toBe('snapshot 日本語');
    expect(pc.receive(phone.seal('merged')).message).toBe('merged');
    expect(phone.receive(pc.seal('second')).message).toBe('second');
  });

  it('accepts the secret typed differently on each side', () => {
    expect(pair('abcd efgh jklm np23', SECRET).pc.ready).toBe(true);
  });

  it('never sends the secret', () => {
    const pc = new LinkSession('pc', SECRET, random);
    const phone = new LinkSession('phone', SECRET, random);
    const frames = [pc.hello()];
    frames.push(phone.receive(frames[0]).reply!);
    frames.push(pc.receive(frames[1]).reply!);
    frames.push(phone.receive(frames[2]).reply!);
    const seen = frames.map((f) => new TextDecoder().decode(f)).join('');
    expect(seen).not.toContain('ABCD');
  });

  it('refuses a PC with the wrong secret, before the phone proves anything', () => {
    const pc = new LinkSession('pc', 'ZZZZ-ZZZZ-ZZZZ-ZZZZ', random);
    const phone = new LinkSession('phone', SECRET, random);
    const proof = pc.receive(phone.receive(pc.hello()).reply!).reply!;
    expect(kindOf(() => phone.receive(proof))).toBe('auth');
    expect(phone.ready).toBe(false);
  });

  it('refuses a phone with the wrong secret', () => {
    const pc = new LinkSession('pc', SECRET, random);
    // A fake phone that answers with its own proof, not knowing the secret.
    const fake = new LinkSession('phone', 'ZZZZ-ZZZZ-ZZZZ-ZZZZ', random);
    fake.receive(pc.hello());
    const challenge = new TextEncoder().encode(JSON.stringify({ t: 'challenge', v: 1, n: '00'.repeat(16) }));
    pc.receive(challenge);
    const proof = new TextEncoder().encode(JSON.stringify({ t: 'proof', p: 'ab'.repeat(32) }));
    expect(kindOf(() => pc.receive(proof))).toBe('auth');
  });

  it('refuses a replayed proof from an earlier connection', () => {
    const pc = new LinkSession('pc', SECRET, random);
    const old = new LinkSession('phone', SECRET, random);
    const oldProof = pc.receive(old.receive(pc.hello()).reply!).reply!;
    const phone = new LinkSession('phone', SECRET, random);
    phone.receive(new LinkSession('pc', SECRET, random).hello());
    expect(kindOf(() => phone.receive(oldProof))).toBe('auth');
  });

  it('refuses changed, replayed, reordered and oversized messages', () => {
    const { pc, phone } = pair();
    const changed = pc.seal('hello');
    changed[0] ^= 1;
    expect(kindOf(() => phone.receive(changed))).toBe('tamper');

    const b = pair();
    const first = b.pc.seal('one');
    const second = b.pc.seal('two');
    expect(kindOf(() => b.phone.receive(second))).toBe('tamper'); // out of order
    const c = pair();
    const once = c.pc.seal('one');
    c.phone.receive(once);
    expect(kindOf(() => c.phone.receive(once))).toBe('tamper'); // replayed
    expect(first.length).toBeGreaterThan(0);

    expect(kindOf(() => phone.receive(new Uint8Array(MAX_FRAME_BYTES)))).toBe('size');
  });

  it('refuses a message sent the other way back to its sender', () => {
    const { pc } = pair();
    const own = pc.seal('echo');
    expect(kindOf(() => pc.receive(own))).toBe('tamper');
  });

  it('refuses frames out of the handshake order and garbage', () => {
    const phone = new LinkSession('phone', SECRET, random);
    expect(kindOf(() => phone.receive(new TextEncoder().encode('{"t":"proof","p":"00"}')))).toBe('protocol');
    expect(kindOf(() => new LinkSession('phone', SECRET, random).receive(new Uint8Array([1, 2, 3])))).toBe('protocol');
    expect(kindOf(() => phone.seal('too early'))).toBe('protocol');
    expect(kindOf(() => new LinkSession('phone', SECRET, random).hello())).toBe('protocol');
  });
});

describe('HandshakeGuard', () => {
  it('pauses after 5 failures in a minute and turns off after 20', () => {
    const guard = new HandshakeGuard();
    let t = 0;
    for (let i = 0; i < 4; i++) expect(guard.fail((t += 1000))).toBe('ok');
    expect(guard.fail((t += 1000))).toBe('pause');
    expect(guard.paused(t + 1)).toBe(true);
    expect(guard.paused(t + PAUSE_MS)).toBe(false);
    // Spread out, so never 5 in a minute: still off at 20.
    const results = [];
    for (let i = 5; i < 20; i++) results.push(guard.fail((t += 20_000)));
    expect(results.slice(0, -1).every((r) => r === 'ok')).toBe(true);
    expect(results.at(-1)).toBe('off');
  });
});
