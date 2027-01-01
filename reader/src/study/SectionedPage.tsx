export interface IndexEntry<Id extends string> {
  id: Id;
  label: string;
  /** Something in the section waits for the learner. */
  attention?: boolean;
}

export interface IndexGroup<Id extends string> {
  name?: string;
  items: IndexEntry<Id>[];
}

/** The section index of Settings and Data: one section shows at a time, the others stay mounted and hidden. */
export function SectionIndex<Id extends string>({ label, groups, current, onPick }: { label: string; groups: IndexGroup<Id>[]; current: Id; onPick: (id: Id) => void }) {
  return (
    <nav className="section-index" aria-label={label}>
      {groups.map((group, i) => (
        <div key={group.name ?? i} className="section-index-group" role={group.name ? 'group' : undefined} aria-label={group.name}>
          {group.name && (
            <p className="eyebrow" aria-hidden="true">
              {group.name}
            </p>
          )}
          {group.items.map((item) => (
            <button
              key={item.id}
              type="button"
              className="button quiet section-entry"
              data-part={item.id}
              aria-current={item.id === current ? 'true' : undefined}
              onClick={() => onPick(item.id)}
            >
              {item.label}
              {item.attention && <span className="section-attention" role="img" aria-label="(needs attention)" />}
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}
