import { centsText, usdDown, usdUp, usualCostUsd } from '../explainCost';
import { DEFAULT_EFFORTS, MODELS, type AiUse, type Effort } from '../explainModels';

const price = (id: string, use: AiUse, effort: Effort = DEFAULT_EFFORTS[use]) => centsText(usualCostUsd(MODELS.find((m) => m.id === id)!, use, effort));

it('words the price of a song and of a line from the list prices', () => {
  expect(price('gpt-6-luna', 'songs')).toBe('0.8¢');
  expect(price('claude-opus-5-6', 'songs')).toBe('34¢');
  expect(price('gpt-6.2-sol', 'line')).toBe('1.1¢');
  expect(price('claude-opus-5-6', 'again')).toBe('2.8¢');
  expect(price('claude-opus-5-6', 'again', 'high')).toBe('4.6¢');
});

it('rounds a cost up and what is left down', () => {
  expect([usdUp(0.001), usdUp(0.42), usdUp(0)]).toEqual(['$0.01', '$0.42', '$0.00']);
  expect([usdDown(0.809), usdDown(0.8), usdDown(-1)]).toEqual(['$0.80', '$0.80', '$0.00']);
});
