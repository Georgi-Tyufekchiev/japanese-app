import { LOOKUP_MIN } from '../../overlay/lookups';
import { Empty, Failed, FilteredEmpty, Loading } from '../../ui/States';

/** What the Words table shows in place of its rows: loading, a failed load, filters that hide all, or nothing yet. */
export function WordsState({
  loading,
  error,
  onRetry,
  filtered,
  scope,
  onClear,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  filtered: boolean;
  scope: string;
  onClear: () => void;
}) {
  if (loading) return error ? <Failed message={error} onRetry={onRetry} /> : <Loading>Loading words…</Loading>;
  if (filtered) return <FilteredEmpty onClear={onClear}>No words match</FilteredEmpty>;
  return (
    <Empty>
      {scope === 'met'
        ? 'No words met yet'
        : scope === 'next'
          ? 'Nothing yet: watch a video or play a song'
          : scope === 'lookups'
            ? `Nothing looked up ${LOOKUP_MIN}+ times yet`
            : 'No words match'}
    </Empty>
  );
}
