import { crc32, storedZip } from '../storedZip';

const view = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

describe('storedZip', () => {
  it('computes the standard CRC-32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it('writes stored entries, a central directory and its end record', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new TextEncoder().encode('hello');
    const zip = storedZip(
      [
        { name: 'a.wav', bytes: a },
        { name: '水 mine.wav', bytes: b },
      ],
      new Date(2026, 10, 20, 14, 30, 10),
    );
    const v = view(zip);
    const name2 = new TextEncoder().encode('水 mine.wav').length;
    expect(v.getUint32(0, true)).toBe(0x04034b50);
    expect(v.getUint16(8, true)).toBe(0); // stored
    expect(v.getUint32(14, true)).toBe(crc32(a));
    expect(v.getUint32(18, true)).toBe(3);
    expect(Array.from(zip.slice(35, 38))).toEqual([1, 2, 3]);

    const end = zip.length - 22;
    expect(v.getUint32(end, true)).toBe(0x06054b50);
    expect(v.getUint16(end + 10, true)).toBe(2);
    const centralSize = v.getUint32(end + 12, true);
    const centralStart = v.getUint32(end + 16, true);
    expect(centralStart).toBe(30 + 5 + 3 + 30 + name2 + 5);
    expect(centralSize).toBe(46 + 5 + 46 + name2);
    expect(centralStart + centralSize).toBe(end);
    expect(v.getUint32(centralStart, true)).toBe(0x02014b50);
    // The second central entry points at the second local header.
    expect(v.getUint32(centralStart + 46 + 5 + 42, true)).toBe(30 + 5 + 3);
    // Local time: 14:30:10, 20 November 2026.
    expect(v.getUint16(10, true)).toBe((14 << 11) | (30 << 5) | 5);
    expect(v.getUint16(12, true)).toBe(((2026 - 1980) << 9) | (11 << 5) | 20);
  });
});
