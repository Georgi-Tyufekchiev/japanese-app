import { meansAlike } from './glossLikeness';
import { glossParts, withoutNotes } from './glossNotes';
import type { SongPiece } from './reelsFeed';
import type { Piece } from './sentence';

/**
 * May an exercise grade the learner on this word of this line? (docs/japanese-quality.md 5.) Everything that asks about a
 * word in a sentence goes through here: Reels, Remember, the gap game and its review, cloze on a saved line. The answer is
 * for one kind of exercise, with a reason for every "no": a word whose meaning is open can still be listened for. A caller
 * may refuse more, never less. A word that is refused stays on the screen and can be saved; it is only not asked. Pure.
 */

/**
 * 'meaning': what does it mean here. 'clue': its meaning is shown and the word is asked. 'hearing': which word was sung.
 * 'example': the line stands for the word in an exercise on the word itself.
 */
export type Exercise = 'meaning' | 'clue' | 'hearing' | 'example';

export type Refusal =
  /** The kana may as well be cut another way (`contestedCuts`, utils/sentence.ts). */
  | 'boundary_conflict'
  /** The line does not say which dictionary word it is. */
  | 'identity_unclear'
  /** It has no meaning to show. */
  | 'sense_missing'
  /** It has several everyday meanings and nothing says which is meant. */
  | 'sense_open'
  /** 止まらない and 止まりません are not "to stop". */
  | 'form_changes_meaning'
  /** Its meaning cannot be said in a few words that stand alone. */
  | 'no_label'
  /** A single kana. */
  | 'too_short';

/** Why a set of choices cannot be asked. */
export type ChoiceFault = 'choices_missing' | 'choice_unclear' | 'label_collision' | 'answer_not_single';

// ---- the short label ----

const LABEL_MAX = 40;
/** Verbs that say nothing without what they are done to: "to make (a phone call)" is not "to make". */
const LIGHT = /^to (?:make|take|do|get|have|put|give|set|turn|keep|hold|catch|run|pay|play|draw|pick)$/;
/** A note that is part of the meaning, or narrows it: (a taxi), (of the wind), (in time), (up). */
const TELLS = /^(?:an?|the|one's|of|in|on|up|out|for|with|at|by|as|to|from)\b/;
const EXAMPLES = /\b(?:e\.g\.|esp\.|cf\.|usu\.|i\.e\.|etc\b)/;

/** The first gloss: up to the first ; that is not inside a note. */
function firstGloss(gloss: string): string {
  let first = '';
  for (const { text, note } of glossParts(gloss)) {
    const end = note ? -1 : text.indexOf(';');
    if (end >= 0) return first + text.slice(0, end);
    first += text;
  }
  return first;
}

/** The same few thousand meanings and readings are asked for again and again while a session is put together. */
function remembered(make: (text: string) => string): (text: string) => string {
  const known = new Map<string, string>();
  return (text) => {
    let made = known.get(text);
    if (made === undefined) {
      made = make(text);
      if (known.size >= 20_000) known.clear();
      known.set(text, made);
    }
    return made;
  };
}

const tidy = (text: string): string => text.replace(/\s+/g, ' ').replace(/\s+([,;.])/g, '$1').trim();
const bareOf = (text: string): string => tidy(withoutNotes(text));

/**
 * A meaning as a choice, a clue or a caption shows it: the dictionary's first gloss, whole. It is never cut at a comma ("no,
 * thank you", "10,000") nor before a note that belongs to it ("(public) park", "to make (a phone call)"); examples and other
 * notes go. This is the one place a label is made, so what is checked is what is shown.
 */
export const shortLabel = (gloss: string | null | undefined): string => labelOf(String(gloss ?? ''));

const labelOf = remembered((gloss) => {
  const first = tidy(firstGloss(gloss));
  const bare = bareOf(first);
  const keeps = (note: string, opens: boolean): boolean => {
    // cut short by a limit further up
    if (!note.endsWith(')')) return false;
    const inside = note.slice(1, -1);
    return opens || (EXAMPLES.test(inside) ? LIGHT.test(bare) : TELLS.test(inside));
  };
  const kept = tidy(
    glossParts(first)
      .filter((part, n) => !part.note || keeps(part.text, n === 0))
      .map((part) => part.text)
      .join(''),
  );
  return kept.length <= LABEL_MAX || bare === '' ? kept : bare;
});

/** A note or a second half that a verb form put in the label would lose: "to make (a phone call)", "no, thank you". */
export const hasMore = (label: string): boolean => /[(,]/.test(label);

/** Two labels that differ only in a note or a "to" are one answer. */
export const labelKey = (gloss: string | null | undefined): string => keyOfLabel(String(gloss ?? ''));
const keyOfLabel = remembered((gloss) => {
  const label = shortLabel(gloss).toLowerCase();
  return (bareOf(label) || label).replace(/^to /, '');
});

/** "look!", "things like …", "-like": a call or half a phrase, nothing to choose between. */
const NO_ANSWER = /[!?…]|\.\.\.|^-|-$/;

/** Can the meaning stand as an answer by itself? */
export function standsAlone(gloss: string | null | undefined): boolean {
  const label = shortLabel(gloss);
  if (label === '' || NO_ANSWER.test(label) || String(gloss).startsWith('...')) return false;
  // the note that said what is made did not fit
  return !(LIGHT.test(label) && firstGloss(String(gloss)).includes('('));
}

// ---- a word ----

/**
 * The steps of a form (`utils/deinflect.ts`) after which the word still means what the dictionary says: 光って, 光った, 光れば,
 * 静かな. What happens is the same; when, how politely and before what is not asked. Each step stands here by its whole name:
 * "Polite negative" is not "Polite". Any other step, a new one too, changes the meaning until it is put here.
 */
export const KEEPS_MEANING: ReadonlySet<string> = new Set([
  'Polite', 'Past', 'Polite past', 'て-form', 'ます-stem', 'Adverb (く)',
  'だ: is', 'な: before a noun', 'で: … and', 'に: adverb', 'き: before a noun (old い)', 'う: adverb (old く)',
  'ている: is …ing / has …', 'てる: is …ing (casual ている)', 'てっ: is …ing (casual てる)', 'てらっしゃる: is …ing, honorific (casual ていらっしゃる)',
  'てくる: … and come / starts to', 'ていく: … and go / goes on', 'てく: … and go (casual ていく)',
  'ながら: while …ing', 'たり: things like …ing', 'たら: if / when', 'ば: if',
]);

/** The steps of a piece's form that change what the word says: 食べません is not "to eat". */
const changedBy = (piece: SongPiece): string[] => (piece.form ?? '').split(' · ').filter((step) => step !== '' && !KEEPS_MEANING.has(step));

/** Every reason why this exercise may not grade the word; none when it may. */
export function refusals(piece: SongPiece, exercise: Exercise): Refusal[] {
  const out: Refusal[] = [];
  if (piece.contested) out.push('boundary_conflict');
  else if (piece.uncertain) out.push('identity_unclear');
  if (exercise === 'hearing' || exercise === 'example') return out;
  if (piece.kind === 'word' && /^[ぁ-ゖァ-ヺ]$/.test(piece.surface)) out.push('too_short');
  if (piece.open) out.push('sense_open');
  if (!piece.gloss) out.push('sense_missing');
  else if (!standsAlone(piece.gloss)) out.push('no_label');
  // the gloss is the dictionary form's; a clue names the form (`clueFor`), unless the meaning does not fit in one
  if ((exercise === 'meaning' || hasMore(shortLabel(piece.gloss))) && changedBy(piece).length > 0) out.push('form_changes_meaning');
  return out;
}

export const mayAsk = (piece: SongPiece, exercise: Exercise): boolean => refusals(piece, exercise).length === 0;

/**
 * Is it sure where the pieces `from`..`to` of a sentence are cut? A particle or a form blanked beside a word that may as well
 * be cut another way may not be one at all (`boundary_conflict`).
 */
export const cutIsSure = (pieces: readonly Piece[], from: number, to: number): boolean =>
  !pieces.slice(Math.max(0, from), to + 1).some((p) => p.kind === 'word' && p.contested);

// ---- the choices beside it ----

/** How a piece sounds, in hiragana. */
export const soundOf = (piece: SongPiece): string => inHiragana(piece.reading ?? piece.surface);
const inHiragana = remembered((text) => text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)));

/**
 * Could the meaning of `other` be right for `answer` as well? The same label, a near synonym, or a word the dictionary gives
 * one of the answer's meanings, the ones not meant here too: "to draw" beside かく "to write" asks which かく, not what it means.
 */
export const sharesMeaning = (answer: SongPiece, other: SongPiece): boolean =>
  labelKey(answer.gloss) === labelKey(other.gloss) ||
  meansAlike(answer.gloss, other.gloss) ||
  (other.wordId != null && !!answer.near?.includes(other.wordId)) ||
  (answer.wordId != null && !!other.near?.includes(answer.wordId));

/** Can the piece stand as a wrong choice for `answer`? */
export function mayStandBeside(answer: SongPiece, other: SongPiece, exercise: 'meaning' | 'hearing'): boolean {
  // what a wrong word means need not be sure to tell it by ear
  if (exercise === 'hearing') return soundOf(other) !== soundOf(answer);
  // 何 beside 何も: one is part of the other
  const [a, b] = [soundOf(answer), soundOf(other)];
  if (answer.surface.includes(other.surface) || other.surface.includes(answer.surface) || (Math.min(a.length, b.length) > 1 && (a.startsWith(b) || b.startsWith(a)))) return false;
  return !other.uncertain && !other.open && standsAlone(other.gloss) && !sharesMeaning(answer, other);
}

/** What is wrong with a question as it would be shown; null when it may be asked. The last check before a card and before a log. */
export function choicesFault(answer: SongPiece, choices: readonly SongPiece[], exercise: 'meaning' | 'hearing', isAnswer: (piece: SongPiece) => boolean): ChoiceFault | null {
  if (choices.length !== 3) return 'choices_missing';
  if (choices.filter(isAnswer).length !== 1) return 'answer_not_single';
  const others = choices.filter((c) => !isAnswer(c));
  if (exercise === 'meaning' && others.some((c) => c.uncertain || c.open || !standsAlone(c.gloss))) return 'choice_unclear';
  if (others.some((c) => !mayStandBeside(answer, c, exercise))) return 'label_collision';
  const keys = choices.map((c) => (exercise === 'hearing' ? c.surface : labelKey(c.gloss)));
  return new Set(keys).size === choices.length ? null : 'label_collision';
}

// ---- a line saved for a word ----

/**
 * Does the line hold this very word? 'says': the breakdown takes it for that word. 'may': it is one of the words the text could
 * be, which the learner may have chosen by hand. 'no': another word stands there, or none. `phrases`: the ids of the set phrases
 * in it. Two spellings of one entry are one word.
 */
export function lineSays(pieces: readonly Piece[], wordId: number, phrases: readonly number[] = []): { says: 'says' | 'may' | 'no'; piece: Piece | null } {
  const entry = (id: number): number => Math.floor(id / 100);
  const same = (id: number): boolean => entry(id) === entry(wordId);
  if (phrases.some(same)) return { says: 'says', piece: null };
  const taken = pieces.filter((p) => p.kind === 'word' && same(p.match.word.id));
  const sure = taken.find((p) => p.kind === 'word' && !p.contested && !p.doubted);
  if (sure) return { says: 'says', piece: sure };
  const maybe = taken[0] ?? pieces.find((p) => p.kind === 'word' && p.alternatives.some((m) => same(m.word.id)));
  return maybe ? { says: 'may', piece: maybe } : { says: 'no', piece: null };
}

// ---- translations ----

/** Translations written by people. A source not on this list is not one, whatever it is: a new one has to be added here. */
const HUMAN_SOURCES: ReadonlySet<string> = new Set(['lyricstranslate', 'ccl', 'paste']);
export const isHumanTranslation = (translation: { source: string } | null | undefined): boolean => !!translation && HUMAN_SOURCES.has(translation.source);
