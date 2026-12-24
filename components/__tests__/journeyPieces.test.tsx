import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { PostcardTile } from '@/components/journey/PostcardTile';
import { SouvenirGrid } from '@/components/journey/Souvenirs';
import { GIFTS } from '@/utils/gifts';
import { roadById } from '@/utils/roads';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, name) => (name === '__esModule' ? true : String(name)) }));
jest.mock('@/assets/prints', () => ({ PRINTS: { tokaido: Array.from({ length: 55 }, (_, i) => i + 1) } }));
jest.mock('@/components/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('@/components/journey/Gifts', () => ({ GiftIcon: 'GiftIcon', giftHeight: () => 40 }));
jest.mock('@/hooks/useTheme', () => {
  const { Colors } = jest.requireActual('@/constants/theme') as typeof import('@/constants/theme');
  return { useTheme: () => ({ colors: Colors.dark, isDark: true }) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const texts = (n: TestInstance): string[] => n.children.flatMap((c) => (typeof c === 'string' ? [c] : texts(c)));

async function render(element: React.ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  const all = (pred: (n: TestInstance) => boolean) => root.container.queryAll(pred, { includeSelf: true });
  return { shown: texts(root.container).join(''), labels: all((n) => !!n.props.accessibilityLabel).map((n) => n.props.accessibilityLabel as string), all };
}

describe('a souvenir not brought home yet', () => {
  it('gives away neither its drawing nor its name', async () => {
    const [first, second] = GIFTS;
    const { shown, labels, all } = await render(<SouvenirGrid gifts={[first, second]} earned={[first.gift]} legs={2} width={358} />);
    expect(shown).toContain(first.english);
    expect(shown).not.toContain(second.name);
    expect(shown).not.toContain(second.english);
    expect(labels.join()).not.toContain(second.english);
    expect(all((n) => n.type === 'GiftIcon')).toHaveLength(1);
  });
});

describe('a station not reached yet', () => {
  it('shows its name and number, never its print', async () => {
    const road = roadById('tokaido');
    const locked = await render(<PostcardTile road={road} station={road.stations[13]} width={110} locked />);
    expect(locked.all((n) => n.props.source !== undefined)).toHaveLength(0);
    expect(locked.labels).toContain('原, Hara: not yet');
    const reached = await render(<PostcardTile road={road} station={road.stations[13]} width={110} />);
    expect(reached.all((n) => n.props.source !== undefined).map((n) => n.props.source)).toEqual([14]);
  });
});
