import { decodeFrame, encodeFrame, isPrivateAddress, isPrivateHost, MAX_FRAME_BYTES } from '../link';

describe('isPrivateHost', () => {
  it('allows the home network only', () => {
    for (const host of ['192.168.1.23', '10.0.0.5', '172.16.0.1', '172.31.255.255', 'iPhone.local', 'my-ipad.local']) {
      expect(isPrivateHost(host)).toBe(true);
    }
    for (const host of ['8.8.8.8', '172.32.0.1', '127.0.0.1', 'example.com', '192.168.1', '192.168.1.300', 'local', '010.1.2.3', '172.016.0.5', '192.168.01.2']) {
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

describe('frames', () => {
  it('carry UTF-8 text and refuse oversized ones', () => {
    expect(decodeFrame(encodeFrame('漢字 snapshot'))).toBe('漢字 snapshot');
    expect(() => decodeFrame(new Uint8Array(MAX_FRAME_BYTES))).toThrow('too large');
  });
});
