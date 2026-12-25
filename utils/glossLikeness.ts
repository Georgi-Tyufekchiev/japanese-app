import { stems } from './fittingGloss';
import { withoutNotes } from './glossNotes';

/**
 * Whether two English glosses could both be right for one word, so that one is no wrong answer beside the other
 * (docs/japanese-quality.md 3): they share a word that carries the meaning ("to see; to look" and "to look for") or have
 * near synonyms (to say, to talk). Pure.
 */
const ALIKE = `
say speak talk tell chat converse
see look watch view gaze stare
big large great huge
small little tiny
begin start commence
end finish stop quit cease
fast quick rapid early soon speedy
road street way path route
house home
child kid
heart mind spirit soul feeling emotion
love like fond affection
hear listen ask
go leave depart
return back
nice good well fine
bad poor wrong
now today present
pretty beautiful lovely clean cute
person people man human
world earth society
sad lonely sorrow
happy glad joy fun enjoy pleasure delight
know understand
think believe consider
walk run
continue last
shine sparkle glitter glow light
sound voice noise tone
all every everything whole entire everyone everybody
always forever eternity
morning dawn
night evening
hope wish want desire
meet encounter
hold carry grab grasp grip
take get receive obtain
give hand pass
hot warm
cold cool chilly
fall drop descend
rise climb ascend
true real truth reality
different differ wrong
again more another
inside middle center
near close side
`;
const group = new Map<string, number[]>();
ALIKE.trim()
  .split('\n')
  .forEach((line, n) => {
    for (const word of line.split(' ')) for (const stem of stems(word)) group.set(stem, [...(group.get(stem) ?? []), n]);
  });

const known = new Map<string, ReadonlySet<string>>();
/** The stems of a gloss and its synonym groups; kept, as the feed asks for the same few glosses thousands of times. */
function marks(gloss: string): ReadonlySet<string> {
  let found = known.get(gloss);
  if (!found) {
    const own = stems(withoutNotes(gloss));
    found = new Set([...own, ...own.flatMap((s) => (group.get(s) ?? []).map((n) => `#${n}`))]);
    if (known.size > 5000) known.clear();
    known.set(gloss, found);
  }
  return found;
}

export function meansAlike(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  // "4th day of the month" is not the 5th
  const [n, m] = [/\d+/.exec(a)?.[0], /\d+/.exec(b)?.[0]];
  if (n !== undefined && m !== undefined && n !== m) return false;
  const other = marks(b);
  return [...marks(a)].some((m) => other.has(m));
}
