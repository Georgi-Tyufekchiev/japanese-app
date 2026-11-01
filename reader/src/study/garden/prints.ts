import sources from '../../../../assets/prints/tokaido/sources.json';

/**
 * Hiroshige's prints, one per station (docs/pc-garden.md 4.3): the 800 px JPEGs the phone also uses, bundled by Vite (not
 * `assets/prints/index.ts`, which is for React Native). Each has a credit and a licence in `sources.json`.
 */
const urls = import.meta.glob('../../../../assets/prints/tokaido/*.jpg', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

export function printUrl(station: number): string | null {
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
