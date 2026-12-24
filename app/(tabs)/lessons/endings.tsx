import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ComparisonItem } from '@/components/ComparisonItem';
import { GrammarDiagram } from '@/components/GrammarDiagram';
import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferencePage } from '@/components/reference/ReferencePage';
import { ReferenceItem } from '@/components/ReferenceItem';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { CERTAINTY_DIAGRAMS, CERTAINTY_ENDINGS_GROUP } from '@/utils/diagrams/certainty';
import { ENDING_GROUPS, type SentenceEnding } from '@/utils/sentenceEndings';

/** Where an ending's real sentences come from: its pattern (narrowed to its spellings), or its probe; none without either. */
const loaderFor = (ending: SentenceEnding) =>
  ending.patternId ? forPattern(ending.patternId, ending.search) : ending.probe ? forProbe(ending.probe) : undefined;

/**
 * Sentence endings: what an ending adds to a sentence (ね, よ, かな…) and the ways to guess or pass on what you heard
 * (でしょう, らしい, そうだ…), as reminders (like Making questions). Tap an ending for its note, an example and real
 * sentences; the guessing group ends with "Which one?" tables, then its diagrams (how sure, and based on what).
 */
export default function EndingsScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push(routes.pattern(id));
  const openSentence = (text: string) => router.push(routes.breakdown(text));

  const parts = ENDING_GROUPS.flatMap((group) => [
    {
      title: group.title,
      content: (
        <View>
          {group.endings.map((ending, index) => (
            <ReferenceItem
              key={ending.head}
              first={index === 0}
              head={ending.head}
              meaning={ending.meaning}
              note={ending.note}
              example={ending.example}
              patternId={ending.patternId}
              onPattern={openPattern}
              load={loaderFor(ending)}
              open={open === ending.head}
              onToggle={() => toggle(ending.head)}
              onSentence={openSentence}
            />
          ))}
          {group.compare?.map((comparison) => (
            <ComparisonItem
              key={comparison.title}
              comparison={comparison}
              open={open === `compare:${comparison.title}`}
              onToggle={() => toggle(`compare:${comparison.title}`)}
            />
          ))}
        </View>
      ),
    },
    ...(group.title === CERTAINTY_ENDINGS_GROUP
      ? CERTAINTY_DIAGRAMS.map((diagram) => ({ title: diagram.title, content: <GrammarDiagram diagram={diagram} /> }))
      : []),
  ]);

  return <ReferencePage parts={parts} />;
}
