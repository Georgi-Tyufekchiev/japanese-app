/**
 * The notes in brackets of a dictionary gloss: "dog (Canis (lupus) familiaris)", "to make (a phone call)". A note may hold
 * another, so brackets are counted, never matched by a pattern (docs/japanese-quality.md 5). Pure.
 */

export interface GlossPart {
  /** With its brackets when it is a note. */
  text: string;
  note: boolean;
}

/** A gloss as its text and its notes, in order. A note that never closes (a gloss cut short) runs to the end and has no last bracket. */
export function glossParts(gloss: string): GlossPart[] {
  const parts: GlossPart[] = [];
  let depth = 0;
  let from = 0;
  const cut = (to: number, note: boolean) => {
    if (to > from) parts.push({ text: gloss.slice(from, to), note });
    from = to;
  };
  for (let i = 0; i < gloss.length; i++) {
    if (gloss[i] === '(') {
      if (depth === 0) cut(i, false);
      depth += 1;
    } else if (gloss[i] === ')' && depth > 0) {
      depth -= 1;
      if (depth === 0) cut(i + 1, true);
    }
  }
  cut(gloss.length, depth > 0);
  return parts;
}

/** The gloss without its notes, `gap` where one stood. Spaces are left as they fall. */
export const withoutNotes = (gloss: string, gap = ' '): string => (gloss.includes('(') ? glossParts(gloss).map((p) => (p.note ? gap : p.text)).join('') : gloss);

/** What the notes say, without the outer brackets. */
export const notesOf = (gloss: string): string[] => glossParts(gloss).flatMap((p) => (p.note ? [p.text.slice(1).replace(/\)$/, '')] : []));
