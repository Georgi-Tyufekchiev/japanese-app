import type { ExplainPair, FollowUp, LineExplanation } from './explain';
import { getPattern } from './grammarPatterns';
import type { LineBlock } from './lineBreakdown';
import { stripRuby } from './ruby';
import { hasJapanese, normaliseRepeat } from './songLines';

type Usage = NonNullable<LineExplanation['usage']>;

const usageNotes: Record<Usage, string> = {
  everyday: 'Everyday speech',
  casual: 'Casual speech · best with friends',
  poetic: 'Poetic phrasing · more common in lyrics than conversation',
  unusual: 'Unusual wording · check before using it',
  transcription: 'Possible transcription error · check the original lyrics',
};

// A dictionary-backed contraction says something about the form, not the register of the entire lyric.
const contractions = new Map([
  ['te-iru/てる', 'ている'],
  ['te-shimau/ちゃう', 'てしまう'],
  ['te-shimau/ちまう', 'てしまう'],
  ['te-oku/とく', 'ておく'],
  ['te-iku/てく', 'ていく'],
]);

// Only specific, reusable constructions. A common particle alone is weak evidence for a practice topic.
const practiceForms = new Set(['tai', 'te-shimau', 'te-iru', 'te-oku', 'te-miru', 'te-mo-ii', 'nagara', 'te-hoshii', 'te-aru', 'nakereba']);

export interface LessonHelp {
  usage?: string;
  practice?: ExplainPair;
  lessonRuby?: string;
}

/** Presentation only. Never edit a stored answer, call a provider or change review state. */
export function lessonHelp(line: LineExplanation, blocks: readonly Pick<LineBlock, 'tags'>[], followUps: readonly FollowUp[]): LessonHelp {
  const tags = blocks.flatMap((b) => b.tags);
  const result: LessonHelp = {};
  if (line.usage && !(line.unsure && line.usage === 'everyday')) result.usage = usageNotes[line.usage];
  if (line.unsure || line.usage === 'transcription' || !line.body.length) return result;
  for (const tag of tags) {
    const full = contractions.get(`${tag.patternId}/${tag.text}`);
    if (full && (!line.usage || line.usage === 'casual' || line.usage === 'everyday')) {
      result.usage = `Casual contraction · 〜${tag.text} is short for 〜${full}`;
      break;
    }
  }

  // A rewrite or comparison just above the exercise can give away the answer.
  const visible = [line.text, ...line.body, line.remember, line.bridge ?? '', ...[...line.compare, line.natural]
    .flatMap((pair) => pair ? [pair.japanese, pair.says] : [])].map(normaliseRepeat);
  const fresh = (p: ExplainPair) => {
    const answer = normaliseRepeat(p.japanese);
    return !!answer && hasJapanese(p.japanese) && p.says.trim().length > 0 && !hasJapanese(p.says)
      && !visible.some((text) => text.includes(answer));
  };
  const saved = [line.example, ...followUps.filter((f) => f.kind === 'example').flatMap((f) => f.lines)]
    .find((p): p is ExplainPair => !!p && fresh(p));
  if (saved) return { ...result, practice: saved };

  const ids = new Set(tags.map((t) => t.patternId).filter((id): id is string => !!id && practiceForms.has(id)));
  if (ids.size !== 1) return result;
  const example = getPattern([...ids][0])?.example;
  if (!example) return result;
  const practice = { japanese: stripRuby(example.ja), says: example.en };
  return fresh(practice) ? { ...result, practice, lessonRuby: example.ja } : result;
}
