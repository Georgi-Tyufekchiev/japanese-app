import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ComparisonItem } from '@/components/ComparisonItem';
import { forPattern, forProbe } from '@/components/referenceLoaders';
import { ReferencePage } from '@/components/reference/ReferencePage';
import { ReferenceItem } from '@/components/ReferenceItem';
import { useStackRoutes } from '@/hooks/useStackRoutes';
import { CONNECTOR_GROUPS, STARTER_GROUPS, type Comparison } from '@/utils/connectors';

/**
 * Connectors: the words that open a sentence (それで, ところで…) and the endings that join clauses (て, から, けど…), each
 * grouped by job, as reminders. Tap an item for its note, an example and real sentences; the endings open their grammar
 * point. A group of endings can end with a "Which one?" table (から・ので, けど・のに, the four "if"s).
 */
export default function ConnectorsScreen() {
  const router = useRouter();
  const routes = useStackRoutes();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (key: string) => setOpen((current) => (current === key ? null : key));
  const openPattern = (id: string) => router.push(routes.pattern(id));
  const openSentence = (text: string) => router.push(routes.breakdown(text));
  const compareItem = (comparison: Comparison) => (
    <ComparisonItem comparison={comparison} open={open === `compare:${comparison.title}`} onToggle={() => toggle(`compare:${comparison.title}`)} />
  );

  const parts = [
    ...STARTER_GROUPS.map((group) => ({
      title: `Opening a sentence · ${group.title}`,
      short: group.title,
      content: (
        <View>
          {group.starters.map((starter, index) => (
            <ReferenceItem
              key={starter.text}
              first={index === 0}
              head={starter.text}
              reading={starter.reading}
              meaning={starter.meaning}
              note={starter.note}
              example={starter.example}
              load={forProbe(starter.probe)}
              open={open === `starter:${starter.text}`}
              onToggle={() => toggle(`starter:${starter.text}`)}
              onSentence={openSentence}
            />
          ))}
        </View>
      ),
    })),
    ...CONNECTOR_GROUPS.map((group) => ({
      title: `Joining clauses · ${group.title}`,
      short: group.title,
      content: (
        <View>
          {group.connectors.map((connector, index) => (
            <ReferenceItem
              key={connector.head}
              first={index === 0}
              head={connector.head}
              reading={connector.reading}
              meaning={connector.meaning}
              note={connector.note}
              example={connector.example}
              patternId={connector.patternId}
              onPattern={openPattern}
              load={forPattern(connector.patternId)}
              open={open === `clause:${connector.head}`}
              onToggle={() => toggle(`clause:${connector.head}`)}
              onSentence={openSentence}
            />
          ))}
          {group.compare ? compareItem(group.compare) : null}
        </View>
      ),
    })),
  ];

  return <ReferencePage parts={parts} />;
}
