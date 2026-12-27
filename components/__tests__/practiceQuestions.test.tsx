import { act, type ReactElement } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import { CardQuestion } from '@/components/drills/CardQuestion';
import { ReadingQuestion } from '@/components/drills/ReadingQuestion';
import { QuizChoices } from '@/components/QuizChoices';
import type { Flashcard, ReadingItem } from '@/types/review';

jest.mock('lucide-react-native', () => new Proxy({}, { get: (_, name) => name === '__esModule' ? true : String(name) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('@/components/AudioButton', () => ({ AudioButton: () => null }));
jest.mock('@/components/CardVoice', () => ({ CardVoice: () => null }));
jest.mock('@/components/FlashcardContent', () => ({
  FlashcardFront: () => null, FlashcardBack: () => null, frontQuestion: () => 'Recall.',
}));
jest.mock('@/utils/speech', () => ({ speakAutomatically: jest.fn(), speakJapanese: jest.fn(async () => undefined) }));
const speech = jest.requireMock('@/utils/speech') as { speakAutomatically: jest.Mock; speakJapanese: jest.Mock };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function render(element: ReactElement) {
  const root = createRoot();
  await act(async () => root.render(element));
  const labelled = (label: string): TestInstance => {
    const [found] = root.container.queryAll((n) => n.props.accessibilityRole === 'button'
      && (n.props.accessibilityLabel === label || texts(n).includes(label)));
    if (!found) throw new Error(`No button ${label}`);
    return found;
  };
  const click = (node: TestInstance) => node.props.onClick({ stopPropagation: () => {}, nativeEvent: {} });
  return { root, labelled, click, done: () => act(async () => root.unmount()) };
}

function texts(n: TestInstance): string[] {
  return n.children.flatMap((c) => typeof c === 'string' ? [c] : texts(c));
}

const word = { id: 1, word: '食事', reading: 'しょくじ', meaning: 'meal', conjugation: null, furigana: [{ text: '食事', reading: 'しょくじ' }] };

it('says which choice was wrong and which is the answer', async () => {
  const options = ['あ', 'い', 'う'].map((key) => ({ key, label: key }));
  const view = await render(<QuizChoices options={options} answerKey="い" chosenKey="あ" onChoose={() => {}} />);
  expect(view.labelled('あ, your answer, wrong')).toBeTruthy();
  expect(view.labelled('い, the answer')).toBeTruthy();
  expect(view.labelled('う')).toBeTruthy();
  await view.done();
});

it('logs one answer however fast the choices are tapped', async () => {
  const onAnswer = jest.fn();
  const item = { word, choices: ['しょくじ', 'しょくし'], choicesNa: false, level: 'normal' } as unknown as ReadingItem;
  const view = await render(<ReadingQuestion item={item} header={null} last={false} onAnswer={onAnswer} onNext={() => {}} />);
  const right = view.labelled('しょくじ');
  const wrong = view.labelled('しょくし');
  await act(async () => {
    view.click(wrong);
    view.click(right);
  });
  expect(onAnswer.mock.calls).toEqual([[{ correct: false }]]);
  // The answer is read out only as far as "Auto-play in reviews" allows.
  expect(speech.speakAutomatically.mock.calls).toEqual([['しょくじ']]);
  expect(speech.speakJapanese).not.toHaveBeenCalled();
  expect(texts(view.root.container)).toContain('Check the answer');
  expect(view.labelled('Next')).toBeTruthy();
  await view.done();
});

it('rates a card once', async () => {
  const onAnswer = jest.fn();
  const onNext = jest.fn();
  const card = { kind: 'word', refId: 1, label: '食事' } as unknown as Flashcard;
  const view = await render(
    <CardQuestion item={card} header={null} last onAnswer={onAnswer} onNext={onNext} style="read" aloud={false} engine={null as never} />,
  );
  // The second half of a double tap on the card before lands on Show answer: it answers nothing.
  await act(async () => view.click(view.labelled('Show answer')));
  expect(view.labelled('Show answer')).toBeTruthy();
  const now = Date.now();
  const clock = jest.spyOn(Date, 'now').mockReturnValue(now + 400);
  await act(async () => view.click(view.labelled('Show answer')));
  clock.mockRestore();
  const fine = view.labelled('Fine');
  await act(async () => {
    view.click(fine);
    view.click(fine);
  });
  expect(onAnswer).toHaveBeenCalledTimes(1);
  expect(onNext).toHaveBeenCalledTimes(1);
  await view.done();
});
