import sources from '../../../../assets/prints/tokaido/sources.json';

/**
 * Hiroshige's prints, one per station (docs/pc-garden.md 4.3): the 800 px JPEGs the phone also uses, bundled by Vite (not
 * `assets/prints/index.ts`, which is for React Native). Each has a credit and a licence in `sources.json`.
 */
const urls = import.meta.glob('../../../../assets/prints/tokaido/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

/** The sets of prints a learner can choose between (docs/pc-shop.md 4.5). Only the Tōkaidō set is bundled so far. */
export type PrintEdition = 'tokaido';
export const DEFAULT_EDITION: PrintEdition = 'tokaido';

/** Every place a print shows goes through here, so the learner's edition applies everywhere at once. */
export function printFor(station: number, _edition: PrintEdition = DEFAULT_EDITION): string | null {
  return urls[`../../../../assets/prints/tokaido/${String(station).padStart(2, '0')}.jpg`] ?? null;
}

export interface PrintSource {
  station: number;
  page: string;
  source: string;
  licence: string;
  credit: string;
}

export function printSource(station: number): PrintSource | null {
  return (sources as PrintSource[]).find((s) => s.station === station) ?? null;
}
