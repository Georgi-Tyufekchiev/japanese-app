/**
 * Tama's journey (docs/garden.md 4): one leg along the roads (utils/roads.ts) per study day (a local day with any
 * review, practice included, as for the streak). Derived from the review log and the date, never stored.
 */
import { giftAt } from './garden';
import { placeAt, TOTAL_LEGS, type Place } from './roads';
import type { Station } from './tokaido';

export interface JourneyFacts {
  /** Study days before today. */
  studyDaysBefore: number;
  studiedYesterday: boolean;
  studiedToday: boolean;
  /** The newest postcard (from the last leg walked) has been opened: Tama is no longer waiting with it. */
  postcardSeen: boolean;
  /** Reviews still left in today's set (writing + flashcards, both decks). */
  leftToday: number;
}

/** Legs walked before today's study: one per earlier study day, until every road is walked. */
export function legsWalked(studyDaysBefore: number): number {
  return Math.min(Math.max(studyDaysBefore, 0), TOTAL_LEGS);
}

export type CatState =
  /** Studied yesterday: Tama is back with the postcard from `place`, until the learner opens it. */
  | { kind: 'back'; place: Place }
  /** Not studied since: napping at home, last back from `place` (日本橋 before the first trip). */
  | { kind: 'home'; place: Place }
  /** Studied today, reviews left: Tama sets off for `next` once they are done. */
  | { kind: 'ready'; next: Place }
  /** Today's set is done: on the way to `next`. */
  | { kind: 'away'; next: Place }
  /** Every road is walked: resting at the last station. */
  | { kind: 'rest'; place: Place };

export function catState(facts: JourneyFacts): CatState {
  const legs = legsWalked(facts.studyDaysBefore);
  // Yesterday's trip ended at a new station only while the roads lasted.
  const backToday = facts.studiedYesterday && !facts.postcardSeen && facts.studyDaysBefore <= TOTAL_LEGS;
  if (facts.studiedToday && legs < TOTAL_LEGS) {
    const next = placeAt(legs + 1);
    return facts.leftToday > 0 ? { kind: 'ready', next } : { kind: 'away', next };
  }
  if (backToday) return { kind: 'back', place: placeAt(legs) };
  if (legs === TOTAL_LEGS) return { kind: 'rest', place: placeAt(legs) };
  return { kind: 'home', place: placeAt(legs) };
}

/** Tama's basket in each state of the journey (docs/garden.md 4.1). */
export type TamaPose = 'asleep' | 'waiting' | 'back' | 'away';

export function tamaPose(state: CatState): TamaPose {
  if (state.kind === 'ready') return 'waiting';
  if (state.kind === 'back' || state.kind === 'away') return state.kind;
  return 'asleep';
}

/** A station as the learner reads it: 保土ヶ谷 (Hodogaya). */
export function stationLabel(station: Station): string {
  return `${station.name} (${station.romaji})`;
}

/** What Tama is up to, in a title and one line. Tama has no pronoun, only the name. */
export function tamaStatus(state: CatState, leftToday: number): { title: string; detail: string } {
  switch (state.kind) {
    case 'back': {
      const gift = giftAt(state.place.road.id, state.place.station.index);
      return {
        title: 'ただいま！ Tama is back',
        detail: `With a postcard${gift ? ` and a gift (${gift.name} ${gift.english.toLowerCase()})` : ''} from ${stationLabel(state.place.station)}.`,
      };
    }
    case 'home': {
      const next = placeAt(state.place.leg + 1);
      return {
        title: 'Tama is napping',
        detail:
          state.place.leg === 0
            ? `Study today and Tama sets off along the ${next.road.english} for ${stationLabel(next.station)}.`
            : `Back from ${stationLabel(state.place.station)}. Study today and Tama sets off for ${next.station.name}.`,
      };
    }
    case 'ready':
      return {
        title: 'Tama is packing',
        detail: `${leftToday} more ${leftToday === 1 ? 'review' : 'reviews'} and Tama sets off for ${stationLabel(state.next.station)}.`,
      };
    case 'away':
      return {
        title: 'Tama is on the road',
        detail: `On the way to ${stationLabel(state.next.station)}. Back tomorrow with a postcard.`,
      };
    case 'rest':
      return {
        title: `Tama walked the ${state.place.road.english}`,
        detail: `All ${state.place.road.stations.length - 2} stations walked. Resting at ${stationLabel(state.place.station)}.`,
      };
  }
}

/** What Tama is up to in a few words, for the small widget under Tama's title. */
export function tamaShortLine(state: CatState, leftToday: number): string {
  switch (state.kind) {
    case 'back':
      return `A postcard${giftAt(state.place.road.id, state.place.station.index) ? ' and a gift' : ''} from ${state.place.station.name}.`;
    case 'home':
      return `Study today and Tama sets off for ${placeAt(state.place.leg + 1).station.name}.`;
    case 'ready':
      return `${leftToday} more and Tama sets off for ${state.next.station.name}.`;
    case 'away':
      return `Off to ${state.next.station.name}! Back tomorrow.`;
    case 'rest':
      return `Resting in ${state.place.station.name}.`;
  }
}

/** Tama's one line in the Today card: what Tama is up to, and the thirsty plants when napping. */
export function tamaLine(state: CatState, leftToday: number, thirsty: number): string {
  const plants = `${thirsty} ${thirsty === 1 ? 'plant is' : 'plants are'} thirsty in your garden.`;
  switch (state.kind) {
    case 'back':
      return `ただいま！ A postcard${giftAt(state.place.road.id, state.place.station.index) ? ' and a gift' : ''} from ${state.place.station.name}.`;
    case 'home':
      return thirsty > 0
        ? `Tama is napping. ${plants}`
        : `Tama is napping. Study today and Tama sets off for ${placeAt(state.place.leg + 1).station.name}.`;
    case 'ready':
      return `${leftToday} more ${leftToday === 1 ? 'review' : 'reviews'} and Tama sets off for ${state.next.station.name}.`;
    case 'away':
      return `A note in the basket: “Off to ${state.next.station.name}! Back tomorrow.”`;
    case 'rest': {
      const resting = `Tama is resting in ${state.place.station.name}.`;
      return thirsty > 0 ? `${resting} ${plants}` : resting;
    }
  }
}
