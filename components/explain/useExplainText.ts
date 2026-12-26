import { useEffect, useState } from 'react';

import { lineContext, readingsFor, type AroundLine } from '@/services/explainText';
import type { FuriganaSegment } from '@/types/kanji';
import type { FollowUp, LineExplanation } from '@/utils/explain';
import { refersTo, withRuby } from '@/utils/explainText';
import type { LineBlock } from '@/utils/lineBreakdown';

/** The longest the text waits for its readings before it shows plain. */
const WAIT_MS = 150;

export interface ExplainText {
  /** False for a moment, so the readings do not push the text about as they arrive. */
  ready: boolean;
  /** A text of the answer in ruby bracket syntax. */
  ruby: (text: string) => string;
  /** The lines around that the explanation speaks of. */
  before: AroundLine | null;
  after: AroundLine | null;
}

interface Read {
  source: string;
  readings: Map<string, FuriganaSegment[]>;
  before: AroundLine | null;
  after: AroundLine | null;
}

const NOTHING: ReadonlyMap<string, FuriganaSegment[]> = new Map();

/** Furigana for a line's explanation and follow-ups, and the lines around it that it mentions. */
export function useExplainText(line: string, title: string | null, blocks: readonly LineBlock[], explanation: LineExplanation | null, followUps: readonly FollowUp[]): ExplainText {
  const said = explanation ? [...explanation.body, explanation.remember, explanation.bridge ?? ''] : [];
  const rest = explanation ? [...explanation.compare, ...[explanation.natural, explanation.example].flatMap((pair) => pair ? [pair] : [])] : [];
  const texts = [...said, ...[...rest, ...followUps.flatMap((f) => f.lines)].flatMap((p) => [p.japanese, p.says]), ...followUps.flatMap((f) => f.body)];
  const wanted = explanation ? JSON.stringify([said, texts]) : null;
  const source = JSON.stringify([line, title]);
  const [loaded, setRead] = useState<Read | null>(null);
  const read = loaded?.source === source ? loaded : null;
  const [waited, setWaited] = useState<string | null>(null);
  const has = wanted !== null;

  useEffect(() => {
    if (!has) return;
    const timer = setTimeout(() => setWaited(source), WAIT_MS);
    return () => clearTimeout(timer);
  }, [has, source]);

  useEffect(() => {
    if (wanted === null) return;
    let active = true;
    const [mentioned, all] = JSON.parse(wanted) as [string[], string[]];
    void (async () => {
      const context = await lineContext(line, title).catch(() => ({ line: [], before: [], after: [] }));
      const at = refersTo(
        mentioned,
        line,
        context.before.map((l) => l.text),
        context.after.map((l) => l.text),
      );
      const before = at.before === null ? null : context.before[at.before];
      const after = at.after === null ? null : context.after[at.after];
      const known = [context.line, blocks.flatMap((b) => b.parts.map((p): FuriganaSegment => (p.reading ? { text: p.text, reading: p.reading } : { text: p.text }))), ...[...context.before, ...context.after].map((l) => l.segments)];
      const readings = await readingsFor(all, known);
      if (active) setRead({ source, readings, before, after });
    })();
    return () => {
      active = false;
    };
  }, [wanted, line, title, blocks, source]);

  const readings = read?.readings ?? NOTHING;
  return {
    ready: read !== null || waited === source,
    ruby: (text) => withRuby(text, readings),
    before: read?.before ?? null,
    after: read?.after ?? null,
  };
}
