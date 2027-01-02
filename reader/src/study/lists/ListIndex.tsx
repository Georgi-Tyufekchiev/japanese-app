import type { CustomList } from '@/types/kanji';

/** One line per list, its counts in aligned columns (empty when none). */
export function ListIndex({ lists, selected, onPick }: { lists: CustomList[]; selected: number | null; onPick: (id: number) => void }) {
  return (
    <div className="lists-index" role="group" aria-label="Lists">
      <p className="lists-index-head" aria-hidden="true">
        <span>List</span>
        <span>Kanji</span>
        <span>Words</span>
      </p>
      {lists.map((list) => (
        <button
          key={list.id}
          className={selected === list.id ? 'on' : ''}
          aria-current={selected === list.id || undefined}
          title={list.name}
          onClick={() => onPick(list.id)}
        >
          <span className="lists-index-name">{list.name}</span>
          <span className="lists-index-count">{list.kanjiCount || ''}</span>
          <span className="lists-index-count">{list.wordCount || ''}</span>
        </button>
      ))}
    </div>
  );
}
