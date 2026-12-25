import { tag } from '../breakdownTags';
import type { ExplainPoint } from '../explain';
import { placePoints } from '../explainPlaces';
import type { LineBlock } from '../lineBreakdown';

/** A row: its word, then the particle or ending on it (marked as such), and the chips under it. */
const row = (word: string, glue = '', chips: string[] = glue ? [glue] : []): LineBlock => ({
  parts: [{ text: word, reading: null }, ...(glue ? [{ text: glue, reading: null, glue: true as const }] : [])],
  text: word + glue,
  english: [],
  tags: chips.map((c) => tag(c, 'x', null)),
  to: null,
});
const point = (text: string, why = text): ExplainPoint => ({ text, why });
const places = (line: string, blocks: LineBlock[], points: ExplainPoint[]) => {
  const { at, rest } = placePoints(line, blocks, points);
  return { at: at.map((list) => list.map((p) => p.why)), rest: rest.map((p) => p.why) };
};

describe('placePoints', () => {
  it('gives the second が to the second が', () => {
    const blocks = [row('星', 'が'), row('風', 'が'), row('鳴る')];
    expect(places('星が風が鳴る', blocks, [point('が', 'first'), point('が', 'second')])).toEqual({ at: [['first'], ['second'], []], rest: [] });
    // More of them than rows: back to one that has it.
    expect(places('星が鳴る', [row('星', 'が'), row('鳴る')], [point('が', 'a'), point('が', 'b')])).toEqual({ at: [['a', 'b'], []], rest: [] });
  });

  it('takes the particle で, not the で inside a word', () => {
    const blocks = [row('でかける'), row('駅', 'で'), row('待つ')];
    expect(places('でかける駅で待つ', blocks, [point('で')])).toEqual({ at: [[], ['で'], []], rest: [] });
    // Without a chip the glue still wins over the word.
    expect(places('でかける駅で', [row('でかける'), row('駅', 'で', [])], [point('で')])).toEqual({ at: [[], ['で']], rest: [] });
    // A chip written with a wave dash, and a point in wide letters, still meet.
    expect(places('見てた', [row('見', 'てた', ['〜てた'])], [point('てた')])).toEqual({ at: [['てた']], rest: [] });
  });

  it('puts an old answer that runs over two rows where it starts', () => {
    const blocks = [row('笑っ'), row('ている', 'よ')];
    expect(places('笑っているよ', blocks, [point('っているよ')])).toEqual({ at: [['っているよ'], []], rest: [] });
  });

  it('leaves what no phrase holds', () => {
    const blocks = [row('空', 'を'), row('見る')];
    expect(places('空を見る', blocks, [point('ので'), point('を')])).toEqual({ at: [['を'], []], rest: ['ので'] });
  });
});
