import { act, type ReactElement } from 'react';
import { AccessibilityInfo, Switch, Text } from 'react-native';
import { createRoot } from 'test-renderer';

import { SettingRow } from '@/components/SettingRow';
import { useAnnounce } from '@/hooks/useAnnounce';

jest.mock('@/components/InfoButton', () => ({ InfoButton: () => null }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function render(element: ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  return root;
}

const names = (root: Awaited<ReturnType<typeof render>>) =>
  root.container
    .queryAll((n) => typeof n.props.accessibilityLabel === 'string')
    .map((n) => n.props.accessibilityLabel as string);

it('names a setting row’s Switch after the row, unless it has its own name', async () => {
  const plain = await render(<SettingRow name="Auto-advance"><Switch value={false} /></SettingRow>);
  expect(names(plain)).toContain('Auto-advance');
  const own = await render(<SettingRow name="Writing"><Switch value={false} accessibilityLabel="Fewer new kanji" /></SettingRow>);
  expect(names(own)).toEqual(['Fewer new kanji']);
});

function Result({ line }: { line: string | null }) {
  useAnnounce(line);
  return <Text>{line}</Text>;
}

it('says a result once when it appears, and again only after it has gone', async () => {
  const say = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  const root = await render(<Result line={null} />);
  for (const line of ['Correct', 'Correct', null, 'Correct']) await act(async () => root.render(<Result line={line} />));
  expect(say.mock.calls).toEqual([['Correct'], ['Correct']]);
  say.mockRestore();
});
