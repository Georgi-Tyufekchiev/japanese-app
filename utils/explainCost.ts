import type { AiModel } from './explainModels';

/** Prices of AI explanations as the screens word them. Pure. */

/** A typical song's tokens, at the list price. */
export const songCostUsd = (model: AiModel): number => (3000 * model.inPerM + 5000 * model.outPerM) / 1_000_000;

/** "0.3¢", "5.6¢", "11¢". */
export function centsText(usd: number): string {
  const cents = usd * 100;
  return `${cents < 10 ? cents.toFixed(1) : Math.round(cents)}¢`;
}

// A cost is never shown as less than it is, and what is left never as more.
export const usdUp = (usd: number): string => `$${(Math.ceil(usd * 100 - 1e-6) / 100).toFixed(2)}`;
export const usdDown = (usd: number): string => `$${(Math.max(0, Math.floor(usd * 100 + 1e-6)) / 100).toFixed(2)}`;
