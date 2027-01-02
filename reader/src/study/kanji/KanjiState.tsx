import { Empty, Failed, FilteredEmpty, Loading } from '../../ui/States';

/** What the Kanji grid shows in place of its tiles: loading, a failed load, or nothing matching. */
export function KanjiState({
  loading,
  error,
  onRetry,
  filtered,
  onClear,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  filtered: boolean;
  onClear: () => void;
}) {
  if (loading) return error ? <Failed message={error} onRetry={onRetry} /> : <Loading>Loading kanji…</Loading>;
  if (filtered) return <FilteredEmpty onClear={onClear}>No kanji match.</FilteredEmpty>;
  return <Empty>No kanji match.</Empty>;
}
