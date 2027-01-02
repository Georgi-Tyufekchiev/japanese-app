/**
 * The examples on a pattern's page, the familiar ones first (familiar.ts): the line the learner came from, two of
 * their own sentences, one from the corpus, and the rest behind "More examples".
 */
import { useState } from 'react';

import type { Origin } from '../trail';
import { ExampleList } from './ExampleList';
import type { Familiar } from './familiar';
import type { FamiliarState } from './useFamiliar';

/** The sections, drawn from an answer. */
export function ExampleSections({
  found,
  origin,
  open,
  onMore,
}: {
  found: Familiar;
  origin?: Origin;
  /** "More examples" has been asked for. */
  open: boolean;
  onMore: () => void;
}) {
  return (
    <>
      {found.origin && <ExampleList title={origin?.kind === 'text' ? 'Your sentence' : 'Your line'} examples={[found.origin]} empty="" />}
      {found.mine.length > 0 && <ExampleList title="In your own sentences" examples={found.mine} empty="" />}
      <ExampleList title="Another example" examples={found.other ? [found.other] : []} empty="No checked example in the corpus yet." />
      {open && found.more.length > 0 && <ExampleList title="More examples" examples={found.more} empty="" />}
      {(open ? !found.cursor.done : found.more.length > 0 || !found.cursor.done) && (
        <button className="button quiet small more-examples" data-focus="more-examples" onClick={onMore}>
          More examples
        </button>
      )}
    </>
  );
}

export function PatternExamples({ familiar: { found, retry, more }, origin }: { familiar: FamiliarState; origin?: Origin }) {
  const [open, setOpen] = useState(false);
  if (found === null) return <p className="muted">Finding sentences that really use it…</p>;
  if (found === 'failed')
    return (
      <p className="muted">
        The examples couldn't be read.{' '}
        <button className="link" onClick={retry}>
          Try again
        </button>
      </p>
    );
  return (
    <ExampleSections
      found={found}
      origin={origin}
      open={open}
      onMore={() => {
        setOpen(true);
        more();
      }}
    />
  );
}
