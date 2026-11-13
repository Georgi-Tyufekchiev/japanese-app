import { useEffect, useState } from 'react';

/**
 * Study's sections in the left rail (docs/pc-reader.md 7.4), in the URL's hash so a reload stays put. Alt + the
 * section's number switches from anywhere, and Ctrl+K searches everything (CommandPalette).
 */
export const SECTIONS = [
  { id: 'today', label: 'Today', glyph: '今' },
  { id: 'review', label: 'Review', glyph: '復' },
  { id: 'words', label: 'Words', glyph: '語' },
  { id: 'kanji', label: 'Kanji', glyph: '字' },
  { id: 'grammar', label: 'Grammar', glyph: '法' },
  { id: 'lists', label: 'Lists', glyph: '帳' },
  { id: 'breakdown', label: 'Breakdown', glyph: '文' },
  { id: 'journey', label: 'Journey', glyph: '旅' },
  { id: 'data', label: 'Data', glyph: '蔵' },
  { id: 'settings', label: 'Settings', glyph: '設' },
  // The eleventh: no Alt+number (Alt+1 … Alt+0 are taken), reached from the rail or Ctrl+K.
  { id: 'stats', label: 'Stats', glyph: '計' },
  // The twelfth: no Alt key either; reached from the rail, Ctrl+K and a tile on Today (docs/daily-games.md 4).
  { id: 'daily', label: 'Daily', glyph: '遊' },
] as const;

export type SectionId = (typeof SECTIONS)[number]['id'];

const fromHash = (): SectionId => {
  const raw = window.location.hash.replace(/^#\/?/, '');
  // The garden became the journey: an old bookmark still lands there.
  const id = raw === 'garden' ? 'journey' : raw;
  return SECTIONS.find((s) => s.id === id)?.id ?? 'today';
};

export function useSection(): [SectionId, (id: SectionId) => void] {
  const [section, setSection] = useState(fromHash);
  useEffect(() => {
    const onHash = () => setSection(fromHash());
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      // Alt+1 … Alt+9, then Alt+0 for the tenth section.
      const target = SECTIONS[event.key === '0' ? 9 : Number(event.key) - 1];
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
