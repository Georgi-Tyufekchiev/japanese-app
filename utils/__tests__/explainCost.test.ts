import { centsText, usdDown, usdUp, usualCostUsd } from '../explainCost';
import { MODELS, type AiUse } from '../explainModels';

const price = (id: string, use: AiUse) => centsText(usualCostUsd(MODELS.find((m) => m.id === id)!, use));

it('words the price of a song and of a line from the list prices', () => {
  expect(price('gpt-6-luna', 'songs')).toBe('0.4¢');
  expect(price('claude-opus-5-6', 'songs')).toBe('18¢');
  expect(price('gpt-6.2-sol', 'line')).toBe('0.8¢');
  expect(price('claude-opus-5-6', 'again')).toBe('2.2¢');
});

it('rounds a cost up and what is left down', () => {
  expect([usdUp(0.001), usdUp(0.42), usdUp(0)]).toEqual(['$0.01', '$0.42', '$0.00']);
  expect([usdDown(0.809), usdDown(0.8), usdDown(-1)]).toEqual(['$0.80', '$0.80', '$0.00']);
});
