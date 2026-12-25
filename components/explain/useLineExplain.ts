import * as Clipboard from 'expo-clipboard';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';

import { getExplanation } from '@/services/db/explanations';
import { explainLine, loadExplain, problemText, useExplain, withContext } from '@/services/explain';
import { askQuestion, askUrl, canExplain, explainKey, type ExplainLine, type LineExplanation, type ProviderId } from '@/utils/explain';
import { modelFor, type AiProblem } from '@/utils/explainModels';

const APPS: readonly { provider: ProviderId; name: string }[] = [
  { provider: 'openai', name: 'ChatGPT' },
  { provider: 'claude', name: 'Claude' },
];

interface Options {
  /** What the breakdown lies in (a sheet) closes before AI help opens. */
  onNoKey?: () => void;
  /** An explanation asked by a tap has arrived, also when the breakdown is gone by then. */
  onExplained?: () => void;
}

/**
 * One line's explanation: the kept one, asking for it (only ever on a tap) and the "⋯" menu. One line per mount: give the
 * component another `key` for another line, so nothing of one shows on the next.
 */
export function useLineExplain(line: ExplainLine, title: string | null, { onNoKey, onExplained }: Options) {
  const router = useRouter();
  const version = useExplain((s) => s.version);
  const first = useExplain((s) => modelFor(s.settings.models, 'line', s.keys));
  const second = useExplain((s) => modelFor(s.settings.models, 'again', s.keys));
  const busy = useExplain((s) => s.busy.has(explainKey(line.text, title)));
  /** Undefined while it is read. */
  const [explanation, setExplanation] = useState<LineExplanation | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  /** It came from a tap here, not from an earlier visit. */
  const [arrived, setArrived] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void getExplanation(line.text, title)
      .catch(() => null)
      .then((found) => active && setExplanation(found ?? null));
    return () => {
      active = false;
    };
  }, [line.text, title, version]);
  useEffect(() => {
    loadExplain().catch(() => undefined);
  }, []);

  const ask = async (again: boolean) => {
    setProblem(null);
    setAsking(true);
    const result = await explainLine(line, title, { again }).catch((): AiProblem => 'bad');
    if (result === 'no-key') {
      if (here.current) {
        onNoKey?.();
        router.push('/ai-help' as Href);
      }
    } else if (result) setProblem(problemText(result, (again ? second : first)?.provider ?? 'openai'));
    else {
      setArrived(true);
      onExplained?.();
    }
    const found = await getExplanation(line.text, title).catch(() => null);
    setExplanation(found ?? null);
    setAsking(false);
  };

  /** The question is copied first, in case the app opens without it. */
  const open = async (provider: ProviderId) => {
    const question = askQuestion(await withContext(line, title), title);
    await Clipboard.setStringAsync(question).catch(() => undefined);
    await Linking.openURL(askUrl(provider, question)).catch(() => undefined);
  };

  /** The menu is the confirmation too: asking again is a second paid request. */
  const more = () =>
    Alert.alert('Ask about this line', explanation ? `Asking again ${second ? `goes to ${second.name}` : 'sends the line again'} and counts toward your limit.` : undefined, [
      ...(explanation && canExplain(line.text) ? [{ text: 'Ask again', onPress: () => void ask(true) }] : []),
      ...APPS.map(({ provider, name }) => ({ text: `Open ${name}`, onPress: () => void open(provider) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);

  return {
    explanation: explanation ?? null,
    /** Explain shows only once it is known that there is none. */
    canAsk: explanation === null && canExplain(line.text),
    working: busy || asking,
    arrived,
    problem,
    explain: () => void ask(false),
    more,
  };
}
