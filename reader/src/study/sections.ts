import { useEffect, useState } from 'react';

/**
 * Study's sections and how the left rail groups them (docs/pc-reader.md 7.4, brief in docs/pc-design-review.md 4.1,
 * docs/pc-redesign.md P2). The groups, their names and their order are all here and nowhere else: the rail
 * (App.tsx) only draws `RAIL`, and what the learner chooses at R3 changes values in this file, not structure. The
 * section is in the URL's hash so a reload stays put. Alt + the section's `alt` key switches from anywhere (P8 removes
 * it), and Ctrl+K searches everything (CommandPalette).
 */
export interface SectionInfo {
  id: string;
  label: string;
  /** The kanji drawn before the label in the rail. */
  glyph: string;
  /** The digit of its Alt + number key; none for the sections added after those keys were given out. */
  alt?: string;
  /** Other names Ctrl+K finds it by (what it used to be called). */
  aliases?: readonly string[];
}

const DEFINITIONS = [
  { id: 'today', label: 'Today', glyph: '今', alt: '1' },
  // Review became Practice (P2): `#review` and typing "rev" in Ctrl+K still arrive.
  { id: 'practice', label: 'Practice', glyph: '習', alt: '2', aliases: ['review'] },
  { id: 'words', label: 'Words', glyph: '語', alt: '3' },
  { id: 'kanji', label: 'Kanji', glyph: '字', alt: '4' },
  { id: 'grammar', label: 'Grammar', glyph: '法', alt: '5' },
  { id: 'lists', label: 'Lists', glyph: '帳', alt: '6' },
  { id: 'mined', label: 'Mined lines', glyph: '採' },
  { id: 'breakdown', label: 'Breakdown', glyph: '文', alt: '7' },
  { id: 'journey', label: 'Journey', glyph: '旅', alt: '8' },
  { id: 'data', label: 'Data', glyph: '蔵', alt: '9' },
  { id: 'settings', label: 'Settings', glyph: '設', alt: '0' },
  { id: 'stats', label: 'Stats', glyph: '計' },
  { id: 'daily', label: 'Daily', glyph: '遊' },
] as const satisfies readonly SectionInfo[];

export type SectionId = (typeof DEFINITIONS)[number]['id'];

export const SECTIONS: readonly (SectionInfo & { id: SectionId })[] = DEFINITIONS;

/** A page of its own that opens in a tab (a link in the rail, never a section of Study). */
export interface RailPage {
  kind: 'page';
  id: string;
  label: string;
  glyph: string;
  /** The extension page it opens. */
  href: string;
  title: string;
}

export type RailItem = { kind: 'section'; id: SectionId } | RailPage;

export interface RailGroup {
  id: string;
  /** A heading over the group; none for a group that speaks for itself. */
  label?: string;
  /** Low and quiet: smaller, grey, at the foot of the rail. */
  quiet?: boolean;
  items: readonly RailItem[];
}

const item = (id: SectionId): RailItem => ({ kind: 'section', id });

/** The rail, top to bottom: what the learner does (brief 4.1, principle 4). */
export const RAIL: readonly RailGroup[] = [
  { id: 'now', items: [item('today'), item('practice')] },
  {
    id: 'read',
    label: 'Read and watch',
    items: [
      item('breakdown'),
      {
        kind: 'page',
        id: 'player',
        label: 'Local video',
        glyph: '映',
        href: '/player.html',
        title: "Watch a video file from this computer with the reader's line over it",
      },
      {
        kind: 'page',
        id: 'text',
        label: 'Text reader',
        glyph: '読',
        href: '/text.html',
        title: 'Paste Japanese text or open a .txt file: underlined by what you know, with the share you know',
      },
    ],
  },
  { id: 'mined', items: [item('mined')] },
  { id: 'library', label: 'Library', items: [item('words'), item('kanji'), item('grammar'), item('lists')] },
  { id: 'quiet', quiet: true, items: [item('stats'), item('journey'), item('daily'), item('data'), item('settings')] },
];

/** The section a hash names: an old name still arrives (the garden became the journey, Review became Practice). */
export function sectionFromHash(hash: string): SectionId {
  const raw = hash.replace(/^#\/?/, '');
  const id = raw === 'garden' ? 'journey' : raw === 'review' ? 'practice' : raw;
  return SECTIONS.find((s) => s.id === id)?.id ?? 'today';
}

const fromHash = (): SectionId => sectionFromHash(window.location.hash);

export function useSection(): [SectionId, (id: SectionId) => void] {
  const [section, setSection] = useState(fromHash);
  useEffect(() => {
    const onHash = () => setSection(fromHash());
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      // Alt+1 … Alt+9, then Alt+0: the sections that have an `alt`.
      const target = SECTIONS.find((s) => s.alt !== undefined && s.alt === event.key);
      if (!target) return;
      event.preventDefault();
      window.location.hash = `/${target.id}`;
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKey);
    };
  }, []);
  return [section, (id) => (window.location.hash = `/${id}`)];
}
