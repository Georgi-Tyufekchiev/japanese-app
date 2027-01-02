import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react';

import { mountCard } from '../anypage/card';
import { startAnyPage } from '../anypage/page';
import { hasJapanese, percent } from '../anypage/text';
import { pageStatus, underlinePage } from '../anypage/underline';
import { createPageContext } from '../overlay/context';
import { useOverlay } from '../overlay/store';
import { decodeSubtitleBytes } from '../subtitles/decode';
import { TRY_TEXTS } from '../study/breakdownExamples';
import { Brand } from '../ui/Brand';
import { InfoButton } from '../ui/InfoButton';
import { openStudy } from '../ui/openStudy';
import { PageHeader } from '../ui/PageHeader';
import { isEpubName, readEpub, type EpubBook } from './epub';
import { cleanText, countsLabel, loadRecent, saveRecent, textId, titleOf, withCounts, withEntry, type RecentText } from './recent';

/**
 * The text reader (docs/pc-sources.md V7): a pasted text or a `.txt` file, read with the same underlines, word cards and
 * comprehension % as a web page. The text is drawn here as plain paragraphs (never HTML) and the any-page code does the
 * rest on it; a click on a word opens its card. Recent texts are kept with the % they had.
 */
interface Reading {
  id: string;
  title: string;
  text: string;
  cut: boolean;
}

/** An EPUB is opened for its chapters, so a very large one (pictures) is still fine: only the text is read. */
const MAX_EPUB_BYTES = 200 * 1024 * 1024;

const studyLink = (
  <button className="button quiet" onClick={() => void openStudy()} lang="en">
    Study
  </button>
);

/** Bytes of a file as text (UTF-8, Shift_JIS, EUC-JP or UTF-16), or why not. */
async function readTextFile(file: File): Promise<string> {
  if (file.size > 2 * 1024 * 1024) throw new Error('This file is too large for the text reader (2 MB).');
  return decodeSubtitleBytes(new Uint8Array(await file.arrayBuffer()));
}

export function TextPage() {
  const [reading, setReading] = useState<Reading | null>(null);
  const [recent, setRecent] = useState<RecentText[]>([]);
  const [error, setError] = useState<string | null>(null);
  // The EPUB being read, and the chapter open in it (the chapter list is shown when none is).
  const [book, setBook] = useState<{ book: EpubBook; chapter: number } | null>(null);
  const recentRef = useRef<RecentText[]>([]);
  recentRef.current = recent;

  useEffect(() => {
    void loadRecent().then(setRecent);
  }, []);

  const keep = useCallback((next: RecentText[]) => {
    recentRef.current = next;
    setRecent(next);
    void saveRecent(next);
  }, []);

  const open = useCallback(
    (raw: string, title?: string) => {
      const { text, cut } = cleanText(raw);
      if (!hasJapanese(text)) return setError('There is no Japanese in this text.');
      setError(null);
      const id = textId(text);
      const known = recentRef.current.find((item) => item.id === id);
      const name = title?.trim() || known?.title || titleOf(text);
      keep(withEntry(recentRef.current, { id, title: name, text, at: Date.now(), counts: known?.counts ?? null }));
      setReading({ id, title: name, text, cut });
    },
    [keep],
  );

  const onCounts = useCallback((id: string, counts: RecentText['counts']) => keep(withCounts(recentRef.current, id, counts)), [keep]);

  const openChapter = (opened: EpubBook, chapter: number) => {
    setBook({ book: opened, chapter });
    open(opened.chapters[chapter].text, `${opened.title} · ${opened.chapters[chapter].title}`);
  };

  if (reading) {
    const next = book && book.chapter + 1 < book.book.chapters.length ? () => openChapter(book.book, book.chapter + 1) : undefined;
    return <Reader key={reading.id} reading={reading} onCounts={onCounts} onBack={() => setReading(null)} onNext={next} backLabel={book ? 'Chapters' : 'Texts'} />;
  }
  if (book) return <Chapters book={book.book} current={book.chapter} onOpen={(chapter) => openChapter(book.book, chapter)} onBack={() => setBook(null)} />;
  return (
    <TextStart
      recent={recent}
      error={error}
      onError={setError}
      onBook={(opened) => setBook({ book: opened, chapter: -1 })}
      onOpen={(text, title) => (setBook(null), open(text, title))}
      onRemove={(id) => keep(recentRef.current.filter((item) => item.id !== id))}
    />
  );
}

/** The start: a text to paste in the main column; a file and the texts read before beside it. */
export function TextStart({
  recent,
  error,
  onError,
  onBook,
  onOpen,
  onRemove,
}: {
  recent: RecentText[];
  error: string | null;
  onError: (message: string | null) => void;
  onBook: (book: EpubBook) => void;
  onOpen: (text: string, title?: string) => void;
  onRemove: (id: string) => void;
}) {
  const [pasted, setPasted] = useState('');
  const [title, setTitle] = useState('');
  const [dragging, setDragging] = useState(false);

  const openFile = async (file: File) => {
    try {
      if (isEpubName(file.name)) {
        if (file.size > MAX_EPUB_BYTES) throw new Error('This file is too large to read as a book (200 MB).');
        onError(null);
        return onBook(await readEpub(file));
      }
      onOpen(await readTextFile(file), file.name.replace(/\.[^.]+$/, ''));
    } catch (e) {
      onError(e instanceof Error ? e.message.replace('subtitle file', 'text file') : String(e));
    }
  };
  const chooseFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.txt,text/plain,.epub,application/epub+zip';
    input.addEventListener('change', () => input.files?.[0] && void openFile(input.files[0]));
    input.click();
  };
  // With nothing read yet the editor stands alone in the middle; after that the file and the texts sit beside it.
  const side = recent.length > 0;
  const fileButton = (
    <button className="button quiet" onClick={chooseFile}>
      Open a .txt or .epub…
    </button>
  );
  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files[0];
    if (file) void openFile(file);
  };

  return (
    <div
      className={`tx-page ${side ? 'tx-wide' : 'tx-solo'}${dragging ? ' tx-drop' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={onDrop}
    >
      <PageHeader
        lead={<Brand />}
        title={
          <span lang="en">
            Text reader
            <InfoButton label="the text reader">
              Paste text or drop a .txt or .epub. Words are underlined by what you know: new solid, learning dotted. Click one for its card.
            </InfoButton>
          </span>
        }
        actions={studyLink}
      />
      <div className={side ? 'columns' : undefined}>
        <main className="tx-main">
          <textarea
            className="tx-input"
            lang="ja"
            aria-label="Japanese text"
            placeholder="ここに日本語の文章を貼り付けます"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
          />
          <div className="tx-actions" lang="en">
            <input
              className="tx-input tx-title"
              aria-label="Title (optional)"
              placeholder="Title (optional)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <button className="button" disabled={!pasted.trim()} onClick={() => onOpen(pasted, title)}>
              Read
            </button>
            {!side && fileButton}
          </div>
          {error && (
            <p className="tx-note" role="alert" lang="en">
              {error}
            </p>
          )}
          {!side && !pasted.trim() && (
            <div className="tx-recent tx-try" lang="en">
              <h2>Try one of these</h2>
              <ul>
                {TRY_TEXTS.map((sample) => (
                  <li key={sample.title}>
                    <button className="open" onClick={() => onOpen(sample.text, sample.title)}>
                      <span className="title">{sample.title}</span>
                      <span className="meta" lang="ja">
                        {sample.text.split('\n')[0]}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </main>
        {side && (
          <aside className="tx-side" lang="en">
            <div>{fileButton}</div>
            <div className="tx-recent">
              <h2>Recent</h2>
              <ul>
                {recent.map((item) => (
                  <li key={item.id}>
                    <button className="open" onClick={() => onOpen(item.text, item.title)}>
                      <span className="title" lang="ja">
                        {item.title}
                      </span>
                      <span className="meta">
                        {[countsLabel(item.counts), `${item.text.length.toLocaleString()} characters`, new Date(item.at).toLocaleDateString()].filter(Boolean).join(' · ')}
                      </span>
                    </button>
                    <button className="remove" aria-label={`Remove ${item.title}`} title="Remove from recent" onClick={() => onRemove(item.id)}>
                      ×
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}

/** An EPUB's chapters: one opens like a pasted text (and is listed under Recent on its own). */
function Chapters({ book, current, onOpen, onBack }: { book: EpubBook; current: number; onOpen: (chapter: number) => void; onBack: () => void }) {
  return (
    <div className="tx-page">
      <PageHeader
        lead={<Brand />}
        title={<span lang="ja">{book.title}</span>}
        actions={
          <>
            <button className="button quiet" onClick={onBack} lang="en">
              ← Texts
            </button>
            {studyLink}
          </>
        }
      />
      <p className="tx-note" lang="en">
        {book.chapters.length} {book.chapters.length === 1 ? 'chapter' : 'chapters'}
      </p>
      <div className="tx-recent" lang="en">
        <ul>
          {book.chapters.map((chapter, i) => (
            <li key={i}>
              <button className="open" onClick={() => onOpen(i)} aria-current={i === current ? 'true' : undefined}>
                <span className="title" lang="ja">
                  {chapter.title}
                </span>
                <span className="meta">{chapter.text.length.toLocaleString()} characters</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Reader({
  reading,
  onCounts,
  onBack,
  onNext,
  backLabel,
}: {
  reading: Reading;
  onCounts: (id: string, counts: RecentText['counts']) => void;
  onBack: () => void;
  onNext?: () => void;
  backLabel: string;
}) {
  const article = useRef<HTMLDivElement>(null);
  const [score, setScore] = useState(pageStatus());
  const paragraphs = reading.text.split('\n').filter((line) => line.trim() !== '');

  useEffect(() => {
    const root = article.current;
    if (!root) return;
    const ctx = createPageContext();
    const card = mountCard();
    startAnyPage(ctx, card.host, undefined, {
      click: true,
      commands: false,
      source: () => ({ site: 'text', kind: 'text', videoId: reading.id, title: reading.title.slice(0, 200), show: null }),
    });
    let saveTimer: ReturnType<typeof setTimeout> | undefined;
    let pending: RecentText['counts'] = null;
    const publish = () => {
      const s = pageStatus();
      setScore(s);
      if (s.state === 'done') {
        pending = { words: s.words, known: s.known, learning: s.learning };
        clearTimeout(saveTimer);
        saveTimer = setTimeout(() => {
          onCounts(reading.id, pending);
          pending = null;
        }, 400);
      }
    };
    // The underlines redraw (and recount) when a word's state changes; this runs after them.
    const unsubscribe = useOverlay.subscribe((state, previous) => state.knowledge !== previous.knowledge && publish());
    void underlinePage(card.host, root).then(publish, publish);
    return () => {
      // Leaving at once keeps the latest share too.
      clearTimeout(saveTimer);
      if (pending) onCounts(reading.id, pending);
      unsubscribe();
      ctx.dispose();
      card.dispose();
    };
  }, [reading.id, reading.title, onCounts]);

  return (
    <div className="tx-page">
      <PageHeader
        lead={<Brand />}
        title={<span lang="ja">{reading.title}</span>}
        actions={
          <>
            <button className="button quiet" onClick={onBack} lang="en">
              ← {backLabel}
            </button>
            {onNext && (
              <button className="button quiet" onClick={onNext} lang="en">
                Next chapter →
              </button>
            )}
            {studyLink}
          </>
        }
      />
      <p className="tx-score" lang="en" aria-live="polite">
        {score.state === 'reading' || score.state === 'off'
          ? 'Reading…'
          : score.state === 'error'
            ? 'The words could not be read.'
            : score.words === 0
              ? 'No dictionary words found.'
              : `${percent(score.known, score.words)}% known · ${percent(score.known + score.learning, score.words)}% with learning`}
        {score.state === 'done' && score.words > 0 && (
          <small>
            {score.words} different words{score.truncated || reading.cut ? ' · only the start of a long text' : ''}
          </small>
        )}
      </p>
      <div className="tx-article" lang="ja" ref={article}>
        {paragraphs.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
    </div>
  );
}
