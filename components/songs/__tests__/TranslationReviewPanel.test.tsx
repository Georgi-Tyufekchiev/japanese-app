import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { TranslationReviewPanel } from '../TranslationReviewPanel';
import type { TranslationEntry } from '@/services/songReviews';

jest.mock('@/hooks/useTheme', () => ({ useTheme: () => ({ colors: { text: '#111', textSecondary: '#666', indigoText: '#345', amberText: '#963', border: '#ccc' } }) }));
jest.mock('@/components/FilledButton', () => {
  const React = jest.requireActual<typeof import('react')>('react');
  return { FilledButton: ({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) => React.createElement('button', { accessibilityRole: 'button', onClick: onPress, disabled }, label) };
});
jest.mock('@/services/songReviews', () => ({ changeTranslation: jest.fn(async () => undefined), getSongReviewEntries: jest.fn(async () => []), refreshReviews: jest.fn() }));
jest.mock('@/services/translationReview', () => ({ estimateReviews: jest.fn(async () => ({ usd: 0.001, requests: 1 })), getReviewConsent: jest.fn(async () => true), requestReviews: jest.fn(async () => undefined) }));

const target = { key: 'phrase:0001', fingerprint: 'review:00000001', basis: 'basis', text: '日本語', english: 'Current English', source: 'human' as const, before: [], after: [], title: 'Track' };
const base: TranslationEntry = { songId: 1, key: target.key, basis: 'basis', i: 0, text: target.text, title: 'Track', startMs: 12000, original: 'Current English', english: 'Current English', decision: null, target, review: null, before: [], after: [] };
const hasText = (node: TestInstance, value: string): boolean => node.children.some(child => typeof child === 'string' ? child === value : hasText(child, value));
const button = (root: ReturnType<typeof createRoot>, label: string) => root.container.queryAll(n => n.props.accessibilityRole === 'button' && hasText(n, label) && (typeof n.props.onPress === 'function' || typeof n.props.onClick === 'function'), { includeSelf: true })[0];
const press = (node: TestInstance | undefined) => node?.props.onPress?.() ?? node?.props.onClick?.();

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('TranslationReviewPanel', () => {
  it('reveals ambiguous wording as a possibility and does not offer a default accept', async () => {
    const root = createRoot();
    const entry: TranslationEntry = { ...base, review: { fingerprint: target.fingerprint, verdict: 'ambiguous', suggestion: 'A possible reading', reason: 'The subject is omitted.', evidence: '日本語', uncertain: true } };
    await act(async () => root.render(<TranslationReviewPanel entry={entry} />));
    await act(async () => press(button(root, 'Another reading')));
    expect(root.container.queryAll(n => n.type === 'Text' && n.props.children === 'One possible reading', { includeSelf: true })).toHaveLength(1);
    expect(button(root, 'Accept')).toBeUndefined();
    expect(button(root, 'Keep current')).toBeDefined();
    await act(async () => root.unmount());
  });

  it('keeps edits local until Save wording is tapped', async () => {
    const { changeTranslation } = jest.requireMock('@/services/songReviews') as { changeTranslation: jest.Mock };
    const root = createRoot();
    await act(async () => root.render(<TranslationReviewPanel entry={{ ...base, target: null }} />));
    await act(async () => press(button(root, 'Edit')));
    const input = root.container.queryAll(n => n.type === 'TextInput', { includeSelf: true })[0];
    await act(async () => input.props.onChangeText('Learner wording'));
    expect(changeTranslation).not.toHaveBeenCalled();
    await act(async () => press(button(root, 'Save wording')));
    expect(changeTranslation).toHaveBeenCalledWith([expect.objectContaining({ key: base.key, target: null })], 'manual', 'Learner wording');
    await act(async () => root.unmount());
  });
});
