/**
 * @jest-environment node
 */
import { sha256 } from '../sha256';

const { createHash } = jest.requireActual('crypto') as { createHash: (name: string) => { update: (text: string, encoding: string) => { digest: (as: string) => string } } };

const node = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

describe('sha256', () => {
  it('matches node crypto for every length up to 200, over the block edges', () => {
    for (let n = 0; n <= 200; n++) {
      const text = 'abcdefghij'.repeat(21).slice(0, n);
      expect(sha256(text)).toBe(node(text));
    }
  });

  it('matches for long texts, emoji and Japanese', () => {
    for (const text of ['x'.repeat(5000), 'そらをみる🌟'.repeat(700), '漢字とかな 𠮷 👨‍👩‍👧', 'か\u3099', 'é\n\t"\\', 'a'.repeat(100_000)]) {
      expect(sha256(text)).toBe(node(text));
    }
  });
});
