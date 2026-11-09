import { FOLDER_KEEP, folderCopiesMissing, folderCopiesToPrune, folderCopyName, parseFolderCopyName } from '../folderCopies';

describe('daily folder copies', () => {
  it('names a copy by its kind and day, and reads the name back', () => {
    expect(folderCopyName('kanjiapp', '2026-11-09')).toBe('kanjiapp-backup-2026-11-09.json');
    expect(folderCopyName('pc', '2026-11-09')).toBe('onigi-pc-2026-11-09.json');
    expect(parseFolderCopyName('onigi-pc-2026-11-09.json')).toEqual({ name: 'onigi-pc-2026-11-09.json', kind: 'pc', day: '2026-11-09' });
    expect(parseFolderCopyName('kanjiapp-backup-2026-11-09.json')?.kind).toBe('kanjiapp');
  });

  it('does not take a file the learner downloaded for one of its own', () => {
    expect(parseFolderCopyName('kanjiapp-backup-2026-11-09-14-30-05.json')).toBeNull();
    expect(parseFolderCopyName('onigi-pc-2026-11-09-1430.json')).toBeNull();
    expect(parseFolderCopyName('onigi-pc-2026-11-09 (1).json')).toBeNull();
    expect(parseFolderCopyName('notes.txt')).toBeNull();
  });

  it('says which copies today still lacks', () => {
    const today = '2026-11-09';
    expect(folderCopiesMissing([], today)).toEqual(['kanjiapp', 'pc']);
    expect(folderCopiesMissing([folderCopyName('kanjiapp', today)], today)).toEqual(['pc']);
    expect(folderCopiesMissing([folderCopyName('pc', '2026-11-08'), folderCopyName('kanjiapp', '2026-11-08')], today)).toEqual(['kanjiapp', 'pc']);
    expect(folderCopiesMissing([folderCopyName('kanjiapp', today), folderCopyName('pc', today)], today)).toEqual([]);
  });

  it('keeps the newest week of each kind and nothing else is touched', () => {
    const days = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`);
    const names = [
      ...days.map((d) => folderCopyName('kanjiapp', d)),
      ...days.slice(5).map((d) => folderCopyName('pc', d)),
      'kanjiapp-backup-2026-01-01-09-00-00.json',
      'holiday.jpg',
    ];
    const pruned = folderCopiesToPrune(names);
    expect(FOLDER_KEEP).toBe(7);
    // Ten KanjiApp copies: the three oldest go. Five PC copies: all stay. The hand-made ones are not listed.
    expect(pruned.sort()).toEqual(days.slice(0, 3).map((d) => folderCopyName('kanjiapp', d)).sort());
  });
});
