import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { RubyText } from '@/components/RubyText';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));

/** The characters of each part that can move to the next line on its own. */
async function parts(text: string): Promise<string[]> {
  const root = createRoot();
  await act(async () => root.render(<RubyText text={text} />));
  const row = root.container.children[0] as TestInstance;
  // Each unit is two texts, its reading and then its base.
  const found = row.children.map((part) => texts(part as TestInstance).filter((_t, i) => i % 2 === 1).join(''));
  await act(async () => root.unmount());
  return found;
}

describe('RubyText line breaks', () => {
  it('keeps a closing mark, small kana and ー with the character before', async () => {
    expect(await parts('私[わたし]は学生[がくせい]です。')).toEqual(['私', 'は', '学生', 'で', 'す。']);
    expect(await parts('コーヒーをちょっと、')).toEqual(['コー', 'ヒー', 'を', 'ちょっ', 'と、']);
  });

  it('keeps an opening bracket with what it opens', async () => {
    expect(await parts('「本[ほん]」です')).toEqual(['「本」', 'で', 'す']);
  });
});
