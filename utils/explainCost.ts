import type { AiModel, AiUse, Effort } from './explainModels';

/** Prices of AI explanations as the screens word them. Pure. */

const costUsd = (model: AiModel, input: number, output: number): number => (input * model.inPerM + output * model.outPerM) / 1_000_000;

const LINE_OUT: Record<Effort, number> = { low: 700, medium: 1000, high: 1900 };
const SONG_OUT: Record<Effort, number> = { low: 11000, medium: 14000, high: 24000 };

/** What is typical, reckoned and not yet measured, at the list price: of one line, or of a song of 30 lines. */
export const usualCostUsd = (model: AiModel, use: AiUse, effort: Effort): number =>
  use === 'songs' ? costUsd(model, 14000, SONG_OUT[effort]) : costUsd(model, 2000, LINE_OUT[effort]);

/** "0.3¢", "5.6¢", "11¢". */
export function centsText(usd: number): string {
  const cents = usd * 100;
  return `${cents < 10 ? cents.toFixed(1) : Math.round(cents)}¢`;
}

// A cost is never shown as less than it is, and what is left never as more.
export const usdUp = (usd: number): string => `$${(Math.ceil(usd * 100 - 1e-6) / 100).toFixed(2)}`;
export const usdDown = (usd: number): string => `$${(Math.max(0, Math.floor(usd * 100 + 1e-6)) / 100).toFixed(2)}`;
