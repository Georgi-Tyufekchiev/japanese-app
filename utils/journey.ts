/**
 * Tama's journey along the 東海道 (docs/garden.md 4): one station per study day (a local day with any review,
 * practice included, as for the streak). Derived from the review log and the date, never stored.
 */
import { giftAt } from './garden';
import { LAST_STATION, TOKAIDO, type Station } from './tokaido';

export interface JourneyFacts {
  /** Study days before today. */
  studyDaysBefore: number;
  studiedYesterday: boolean;
  studiedToday: boolean;
  /** Reviews still left in today's set (writing + flashcards, both decks). */
  leftToday: number;
}

/** Stations reached before today's study: one per earlier study day, ending at 京都. */
export function stationsReached(studyDaysBefore: number): number {
  return Math.min(Math.max(studyDaysBefore, 0), LAST_STATION);
}

export type CatState =
  /** Studied yesterday: Tama is back with the postcard from `station`. */
  | { kind: 'back'; station: Station }
  /** Not studied since: napping at home, last back from `station` (日本橋 before the first trip). */
  | { kind: 'home'; station: Station }
  /** Studied today, reviews left: Tama sets off for `next` once they are done. */
  | { kind: 'ready'; next: Station }
  /** Today's set is done: on the way to `next`. */
  | { kind: 'away'; next: Station }
  /** The road is walked: resting in 京都. */
  | { kind: 'kyoto'; station: Station };

export function catState(facts: JourneyFacts): CatState {
  const reached = stationsReached(facts.studyDaysBefore);
  // Yesterday's trip ended at a new station only while the road lasted.
  const backToday = facts.studiedYesterday && facts.studyDaysBefore <= LAST_STATION;
  if (facts.studiedToday && reached < LAST_STATION) {
    const next = TOKAIDO[reached + 1];
    return facts.leftToday > 0 ? { kind: 'ready', next } : { kind: 'away', next };
  }
  if (backToday) return { kind: 'back', station: TOKAIDO[reached] };
  if (reached === LAST_STATION) return { kind: 'kyoto', station: TOKAIDO[reached] };
  return { kind: 'home', station: TOKAIDO[reached] };
}

/** A station as the learner reads it: 保土ヶ谷 (Hodogaya). */
export function stationLabel(station: Station): string {
  return `${station.name} (${station.romaji})`;
}

/** What Tama is up to, in a title and one line. Tama has no pronoun, only the name. */
export function tamaStatus(state: CatState, leftToday: number): { title: string; detail: string } {
  switch (state.kind) {
    case 'back': {
      const gift = giftAt(state.station.index);
      return {
        title: 'ただいま！ Tama is back',
        detail: `With a postcard${gift ? ` and a gift (${gift.name} ${gift.english.toLowerCase()})` : ''} from ${stationLabel(state.station)}.`,
      };
    }
    case 'home':
      return {
        title: 'Tama is napping',
        detail:
          state.station.index === 0
            ? `Study today and Tama sets off along the Tōkaidō for ${stationLabel(TOKAIDO[1])}.`
            : `Back from ${stationLabel(state.station)}. Study today and Tama sets off for ${TOKAIDO[state.station.index + 1].name}.`,
      };
    case 'ready':
      return {
        title: 'Tama is packing',
        detail: `${leftToday} more ${leftToday === 1 ? 'review' : 'reviews'} and Tama sets off for ${stationLabel(state.next)}.`,
      };
    case 'away':
      return {
        title: 'Tama is on the road',
        detail: `On the way to ${stationLabel(state.next)}. Back tomorrow with a postcard.`,
      };
    case 'kyoto':
      return {
        title: 'Tama made it to Kyoto',
        detail: 'All 53 stations walked. Resting by the Sanjō Great Bridge.',
      };
  }
}

/** Tama's one line in the Today card: what Tama is up to, and the thirsty plants when napping. */
export function tamaLine(state: CatState, leftToday: number, thirsty: number): string {
  const plants = `${thirsty} ${thirsty === 1 ? 'plant is' : 'plants are'} thirsty in your garden.`;
  switch (state.kind) {
    case 'back':
      return `ただいま！ A postcard${giftAt(state.station.index) ? ' and a gift' : ''} from ${state.station.name}.`;
    case 'home':
      return thirsty > 0
        ? `Tama is napping. ${plants}`
        : `Tama is napping. Study today and Tama sets off for ${TOKAIDO[state.station.index + 1].name}.`;
    case 'ready':
      return `${leftToday} more ${leftToday === 1 ? 'review' : 'reviews'} and Tama sets off for ${state.next.name}.`;
    case 'away':
      return `A note in the basket: “Off to ${state.next.name}! Back tomorrow.”`;
    case 'kyoto':
      return thirsty > 0 ? `Tama is resting in Kyoto. ${plants}` : 'Tama is resting in Kyoto.';
  }
}

/** Stamps in the stamp book: 日本橋, where the road starts, and every station reached. */
export function earnedStations(studyDaysBefore: number): Station[] {
  return TOKAIDO.slice(0, stationsReached(studyDaysBefore) + 1);
}
