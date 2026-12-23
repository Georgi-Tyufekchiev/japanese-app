import { chainOf } from '../lineChain';

const draw = (targets: (number | null)[]) => chainOf(targets).map((row) => row.map((c) => `${c.up ? '^' : ''}${c.down ? 'v' : ''}${c.from ? 'o' : ''}${c.into ? '>' : ''}`).join('|'));

describe('chainOf', () => {
  it('runs one line through a chain of neighbours', () => {
    expect(draw([1, 2, null])).toEqual(['vo', '^vo>', '^>']);
  });

  it('phrases of one verb share its line', () => {
    expect(draw([2, 2, null])).toEqual(['vo', '^vo', '^>']);
  });

  it('a pair inside another stands nearer to the words', () => {
    expect(draw([3, 2, 3, null])).toEqual(['|vo', 'vo|^v', '^>|^vo', '|^>']);
  });

  it('draws nothing for phrases that stand alone, or a target that is not below', () => {
    expect(chainOf([null, null])).toEqual([[], []]);
    expect(chainOf([null, 0, 9])).toEqual([[], [], []]);
  });
});
