import { centsText, lineCostUsd, songCostUsd, usdDown, usdUp } from '../explainCost';
import { MODELS } from '../explainModels';

const price = (id: string) => centsText(songCostUsd(MODELS.find((m) => m.id === id)!));

it('words the price of a song and of a line from the list prices', () => {
  expect(price('claude-haiku-5-5')).toBe('0.4¢');
  expect(price('gpt-6.2-sol')).toBe('8.9¢');
  expect(price('claude-opus-5-6')).toBe('18¢');
  expect(centsText(lineCostUsd(MODELS.find((m) => m.id === 'claude-opus-5-6')!))).toBe('2.2¢');
});

it('rounds a cost up and what is left down', () => {
  expect([usdUp(0.001), usdUp(0.42), usdUp(0)]).toEqual(['$0.01', '$0.42', '$0.00']);
  expect([usdDown(0.809), usdDown(0.8), usdDown(-1)]).toEqual(['$0.80', '$0.80', '$0.00']);
});
