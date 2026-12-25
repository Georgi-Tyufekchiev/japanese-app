import type { ExplainPoint } from './explain';
import type { LineBlock } from './lineBreakdown';

const norm = (text: string): string => text.normalize('NFKC');
const bare = (text: string): string => norm(text).replace(/^[〜～~]+/, '');

/** Where each row starts in the line; -1: not found (the rows leave out marks and say a repeated phrase once). */
function rowStarts(line: string, blocks: readonly LineBlock[]): number[] {
  let from = 0;
  return blocks.map((block) => {
    const at = line.indexOf(norm(block.text), from);
    if (at >= 0) from = at + norm(block.text).length;
    return at;
  });
}

/** Each reason with the phrase it is about, in the order sung: the second が goes to the second が. */
export function placePoints(line: string, blocks: readonly LineBlock[], points: readonly ExplainPoint[]): { at: ExplainPoint[][]; rest: ExplainPoint[] } {
  const at: ExplainPoint[][] = blocks.map(() => []);
  const rest: ExplainPoint[] = [];
  const whole = norm(line);
  const starts = rowStarts(whole, blocks);
  const used = new Map<string, number>();
  let last = 0;

  const chip = (n: number, text: string) => blocks[n].tags.some((tag) => bare(tag.text) === text);
  const glue = (n: number, text: string) => norm(blocks[n].parts.map((p) => (p.glue ? p.text : ' ')).join('')).includes(text);
  // The row holds it, or (an old answer that runs into the next row) it starts in the row.
  const holds = (n: number, text: string) => {
    if (norm(blocks[n].text).includes(text)) return true;
    if (starts[n] < 0) return false;
    const found = whole.indexOf(text, starts[n]);
    return found >= 0 && found < starts[n] + norm(blocks[n].text).length;
  };

  for (const point of points) {
    const text = bare(point.text);
    const before = used.get(text);
    const from = Math.max(last, before === undefined ? 0 : before + 1);
    const search = (start: number, tests: ((n: number, t: string) => boolean)[]): number => {
      for (const fits of tests) {
        for (let n = start; n < blocks.length; n++) if (fits(n, text)) return n;
      }
      return -1;
    };
    // A chip or an ending anywhere beats the same kana inside a word.
    let row = -1;
    for (const tests of [[chip, glue], [holds]]) {
      row = search(from, tests);
      if (row < 0) row = search(0, tests);
      if (row >= 0) break;
    }
    if (!text || row < 0) {
      rest.push(point);
      continue;
    }
    at[row].push(point);
    used.set(text, row);
    last = row;
  }
  return { at, rest };
}
