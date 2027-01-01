import { useEffect, useRef, useState } from 'react';

import { getKanjiSummaries } from '@/services/db/queries';
import { leitnerName, type KanjiSummary } from '@/types/kanji';

const KANJI = /\p{Script=Han}/u;
/** The mouse rests this long on a kanji before its preview shows (no flicker while moving across text). */
const DELAY_MS = 350;
/** Where previews are not wanted: typing, writing, and the preview itself. */
const SKIP = 'input, textarea, select, .pen-canvas, .palette, .kanji-hover, .kanji-tile, .glyph';

/** The character under the point, if it is a kanji in a text (not an input or the canvas). */
function kanjiAt(x: number, y: number): { literal: string; rect: DOMRect } | null {
  const range = document.caretRangeFromPoint?.(x, y);
  const node = range?.startContainer;
  if (!range || !node || node.nodeType !== Node.TEXT_NODE) return null;
  if ((node.parentElement as Element | null)?.closest(SKIP)) return null;
  const text = node.textContent ?? '';
  // The caret sits before or after the character under the point: try the one it is over.
  for (const at of [range.startOffset, range.startOffset - 1]) {
    if (at < 0 || at >= text.length) continue;
    const ch = String.fromCodePoint(text.codePointAt(at) ?? 0);
    if (!KANJI.test(ch)) continue;
    const glyph = document.createRange();
    glyph.setStart(node, at);
    glyph.setEnd(node, at + ch.length);
    const rect = glyph.getBoundingClientRect();
    if (x >= rect.left - 1 && x <= rect.right + 1 && y >= rect.top - 1 && y <= rect.bottom + 1) return { literal: ch, rect };
  }
  return null;
}

/**
 * A kanji's preview wherever the mouse rests on one in Study (docs/pc-reader.md 4.9): meanings, readings, JLPT and
 * its writing box. Read from the database once per kanji.
 */
export function KanjiHover() {
  const [shown, setShown] = useState<{ kanji: KanjiSummary; rect: DOMRect } | null>(null);
  const cache = useRef(new Map<string, KanjiSummary | null>());
  const timer = useRef(0);
  const current = useRef<string | null>(null);

  useEffect(() => {
    const onMove = (event: MouseEvent) => {
      const found = event.buttons === 0 ? kanjiAt(event.clientX, event.clientY) : null;
      if (found?.literal === current.current) return;
      current.current = found?.literal ?? null;
      window.clearTimeout(timer.current);
      setShown(null);
      if (!found) return;
      timer.current = window.setTimeout(async () => {
        if (!cache.current.has(found.literal)) {
          const [summary] = await getKanjiSummaries([found.literal]).catch(() => []);
          cache.current.set(found.literal, summary ?? null);
        }
        const kanji = cache.current.get(found.literal);
        if (kanji && current.current === found.literal) setShown({ kanji, rect: found.rect });
      }, DELAY_MS);
    };
    // A click is not a rest: no preview over what was clicked until the mouse goes to another kanji.
    const onDown = (event: MouseEvent) => {
      current.current = kanjiAt(event.clientX, event.clientY)?.literal ?? null;
      window.clearTimeout(timer.current);
      setShown(null);
    };
    const hide = () => {
      current.current = null;
      window.clearTimeout(timer.current);
      setShown(null);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', hide);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', hide);
      window.clearTimeout(timer.current);
    };
  }, []);

  if (!shown) return null;
  const { kanji, rect } = shown;
  // Below the kanji, or above it near the bottom of the window; kept inside the window sideways.
  const below = rect.bottom + 180 < window.innerHeight;
  const style = {
    left: Math.max(8, Math.min(rect.left, window.innerWidth - 300)),
    top: below ? rect.bottom + 6 : undefined,
    bottom: below ? undefined : window.innerHeight - rect.top + 6,
  };
  return (
    <div className="kanji-hover" style={style} role="tooltip">
      <span className="kanji-hover-literal" lang="ja">
        {kanji.literal}
      </span>
      <div>
        <p className="kanji-hover-meaning">{kanji.meanings.slice(0, 3).join(', ')}</p>
        {kanji.onyomi.length > 0 && (
          <p lang="ja" className="reading-on">
            {kanji.onyomi.slice(0, 3).join('、')}
          </p>
        )}
        {kanji.kunyomi.length > 0 && (
          <p lang="ja" className="reading-kun">
            {kanji.kunyomi.slice(0, 3).map((r) => r.replace(/-/g, '〜').replace('.', '・')).join('、')}
          </p>
        )}
        <p className="kanji-hover-chips">
          {kanji.jlpt && (
            <span className="chip" style={{ background: `var(--jlpt-${kanji.jlpt})` }}>
              N{kanji.jlpt}
            </span>
          )}
          <span className="chip" style={{ background: `var(--box-${kanji.leitnerBox ?? 'new'})` }}>
            {leitnerName(kanji.leitnerBox)}
          </span>
        </p>
      </div>
    </div>
  );
}
