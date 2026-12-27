import * as Clipboard from 'expo-clipboard';
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';

import type { Asked } from '@/components/explain/Explanation';
import { getExplanation, getFollowUps } from '@/services/db/explanations';
import { findKept } from '@/services/keptAnswers';
import { askFollowUp, explainLine, followBusyKey, loadExplain, problemText, useExplain, withContext } from '@/services/explain';
import { askQuestion, askUrl, canExplain, explainKey, type ExplainLine, type FollowKind, type FollowUp, type LineExplanation, type ProviderId } from '@/utils/explain';
import { modelFor, type AiProblem } from '@/utils/explainModels';

const APPS: readonly { provider: ProviderId; name: string }[] = [
  { provider: 'openai', name: 'ChatGPT' },
  { provider: 'claude', name: 'Claude' },
];

/**
 * The last follow-up asked for each line, so that a breakdown opened again while it is out still says so. Only its entry
 * in the service's `busy` says whether it is.
 */
const lastAsked = new Map<string, Asked>();

interface Options {
  /** What the breakdown lies in (a sheet) closes before AI help opens. */
  onNoKey?: () => void;
  /** An explanation asked by a tap has arrived, also when the breakdown is gone by then. */
  onExplained?: () => void;
}

interface Lookup extends Options {
  /** The phrase the line is part of: asked about when the line has no answer of its own. */
  within?: ExplainLine;
}

/**
 * One line's explanation: the kept one with its follow-ups, asking for either (only ever on a tap) and the "⋯" menu. One
 * line per mount: give the component another `key` for another line, so nothing of one shows on the next.
 */
export function useLineExplain(own: ExplainLine, title: string | null, { within, onNoKey, onExplained }: Lookup) {
  const router = useRouter();
  const version = useExplain((s) => s.version);
  const first = useExplain((s) => modelFor(s.settings.models, 'line', s.keys));
  const second = useExplain((s) => modelFor(s.settings.models, 'again', s.keys));
  /** Whether what shows and is asked is about `within`; settled by the first read. */
  const [wide, setWide] = useState(false);
  const line = wide && within ? within : own;
  const [kept, setKept] = useState<{ others: LineExplanation[]; covered: boolean }>({ others: [], covered: false });
  const key = explainKey(line.text, title);
  const busy = useExplain((s) => s.busy.has(key));
  const out = useExplain((s) => {
    const last = lastAsked.get(key);
    return last && s.busy.has(followBusyKey(line.text, title, last.kind, last.about)) ? last : null;
  });
  /** Undefined while it is read. */
  const [explanation, setExplanation] = useState<LineExplanation | null | undefined>(undefined);
  const [followUps, setFollowUps] = useState<readonly FollowUp[]>([]);
  const [asking, setAsking] = useState(false);
  const [pending, setPending] = useState<Asked | null>(null);
  /** Which of the two shows once there is an explanation. */
  const [tab, setTab] = useState<'explanation' | 'breakdown'>('explanation');
  const [problem, setProblem] = useState<string | null>(null);
  const [followProblem, setFollowProblem] = useState<string | null>(null);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const none = { exact: null, others: [], covered: false };
    void (async () => {
      let text = own.text;
      let found = await findKept(text, title).catch(() => none);
      const wider = !found.exact && !!within && within.text !== own.text;
      if (wider) {
        text = within.text;
        found = await findKept(text, title).catch(() => none);
      }
      const asked = await getFollowUps(text, title).catch(() => []);
      if (!active) return;
      setWide(wider);
      setKept(found);
      setExplanation(found.exact);
      setFollowUps(asked);
    })();
    return () => {
      active = false;
    };
    // Both are rebuilt on every render; their text is what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [own.text, within?.text, title, version]);
  useEffect(() => {
    loadExplain().catch(() => undefined);
  }, []);

  /** Nothing to send with: whatever this lies in closes, and AI help opens. */
  const toKeys = () => {
    if (!here.current) return;
    onNoKey?.();
    router.push('/ai-help' as Href);
  };

  const ask = async (again: boolean) => {
    setProblem(null);
    setFollowProblem(null);
    setAsking(true);
    const result = await explainLine(line, title, { again }).catch((): AiProblem => 'bad');
    if (result === 'no-key') toKeys();
    else if (result) setProblem(problemText(result, (again ? second : first)?.provider ?? 'openai'));
    else {
      setTab('explanation');
      onExplained?.();
    }
    const found = await getExplanation(line.text, title).catch(() => null);
    setExplanation(found ?? null);
    setAsking(false);
  };

  const follow = async (kind: FollowKind, about = '') => {
    setFollowProblem(null);
    setPending({ kind, about });
    lastAsked.set(key, { kind, about });
    const result = await askFollowUp(line, title, kind, about).catch((): AiProblem => 'bad');
    if (result === 'no-key') toKeys();
    else if (result) setFollowProblem(problemText(result, first?.provider ?? 'openai'));
    const found = await getFollowUps(line.text, title).catch(() => null);
    if (found) setFollowUps(found);
    setPending(null);
  };

  /** The question is copied first, in case the app opens without it. */
  const open = async (provider: ProviderId, name: string) => {
    const question = askQuestion(await withContext(line, title), title);
    if (!here.current) return;
    const copied = await Clipboard.setStringAsync(question).catch(() => false);
    if (!here.current) return;
    try {
      await Linking.openURL(askUrl(provider, question));
    } catch {
      if (!here.current) return;
      Alert.alert(`Couldn’t open ${name}`, copied
        ? `Your question was copied. Open ${name} and paste it into a new chat.`
        : 'The question couldn’t be copied either. Try again from the line menu.');
    }
  };

  const working = busy || asking;
  const asked = pending ?? out;

  /** The menu is the confirmation too: asking again is a second paid request. Not offered while one is out. */
  const more = () => {
    const again = (explanation || kept.covered) && canExplain(line.text) && !working && !asked;
    Alert.alert('More for this line', again ? `Asking again ${second ? `goes to ${second.name}` : 'sends the line again'} and counts toward your limit.` : undefined, [
      ...(again ? [{ text: explanation ? 'Ask again' : 'Explain the whole line', onPress: () => void ask(true) }] : []),
      ...APPS.map(({ provider, name }) => ({ text: `Open ${name}`, onPress: () => void open(provider, name) })),
      { text: 'Cancel', style: 'cancel' as const },
    ]);
  };

  return {
    explanation: explanation ?? null,
    /** Explain shows only once it is known that there is none. */
    canAsk: explanation === null && !kept.covered && canExplain(line.text),
    /** The answers about other groupings of these lines, when the lyric has none. */
    others: explanation === null ? kept.others : [],
    /** The lyric all of this is about: the line, or the phrase it is in. */
    about: line,
    working,
    problem,
    explain: () => void ask(false),
    more,
    followUps,
    /** The follow-up that is out. */
    asked,
    followProblem,
    follow: (kind: FollowKind, about?: string) => void follow(kind, about),
    tab,
    setTab,
  };
}
