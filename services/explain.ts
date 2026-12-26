import { AppState } from 'react-native';
import { create } from 'zustand';

import * as db from '@/services/db/explanations';
import { getExplainStyle } from '@/services/db/explainStyle';
import { getGrammarSettings } from '@/services/db/grammarSettings';
import { loadReelSong } from '@/services/db/songImport';
import { withFittingGlosses } from '@/services/db/songGlosses';
import { listSongs, songListName } from '@/services/db/songs';
import { getSongTranslation } from '@/services/db/songTranslations';
import { checkKey, reachable, send } from '@/services/explain/send';
import * as keyStore from '@/services/explain/keys';
import {
  canExplain,
  EXPLAIN_SCHEMA,
  explainKey,
  explainPrompt,
  FOLLOW_SCHEMA,
  followAbout,
  followPrompt,
  linesAround,
  MAX_BATCH,
  readExplanations,
  readFollowUp,
  type ExplainLine,
  type FollowKind,
  type LineExplanation,
  type ProviderId,
} from '@/utils/explain';
import {
  buildCall,
  chargesNothing,
  EFFORTS,
  keyLooksWrong,
  maxOutput,
  modelFor,
  readAnswer,
  usedUsd,
  worstCaseUsd,
  type AiAnswer,
  type AiModel,
  type AiProblem,
  type AiUse,
  type Effort,
} from '@/utils/explainModels';
import { lineBreakdown } from '@/utils/lineBreakdown';
import { isHumanTranslation } from '@/utils/learningEvidence';
import { phraseTranslation, songPhrases } from '@/utils/reelsPhrases';

/**
 * AI explanations of lines: what the screens see. One line or one follow-up on a tap, or the songs the learner picks, one
 * request at a time while the app is in front. Every request goes through `request`: reachable, counted against the limit,
 * sent, settled.
 */

export { countExplanations, getExplanation, getExplanations, LIMIT_CHOICES, listExplainedKeys } from '@/services/db/explanations';
export type { AiSettings, AiUsage } from '@/services/db/explanations';

export interface QueueView {
  state: db.QueueState;
  /** Lines explained, of the lines there are to explain. */
  done: number;
  total: number;
  problem: AiProblem | null;
}

interface ExplainState {
  settings: db.AiSettings;
  usage: db.AiUsage;
  keys: Record<ProviderId, boolean>;
  /** False in a build that cannot keep a key. */
  storeOk: boolean;
  /** Keys of the lines being asked for, and `followBusyKey` of the follow-ups. */
  busy: ReadonlySet<string>;
  /** Goes up when explanations change. */
  version: number;
  /** By song id. */
  queue: ReadonlyMap<number, QueueView>;
  running: boolean;
}

export const useExplain = create<ExplainState>()(() => ({
  settings: db.DEFAULT_SETTINGS,
  usage: { monthUsd: 0, limitUsd: db.DEFAULT_LIMIT_USD, today: {} },
  keys: { openai: false, claude: false },
  storeOk: false,
  busy: new Set(),
  version: 0,
  queue: new Map(),
  running: false,
}));

/** Doubled at high effort, which thinks longer. */
const ONE_LINE_MS = 75_000;
const BATCH_MS = 150_000;
/** Between two requests of the queue. */
const PACE_MS = 5000;

async function keysNow(): Promise<Record<ProviderId, boolean>> {
  const [openai, claude] = await Promise.all([keyStore.hasKey('openai'), keyStore.hasKey('claude')]);
  return { openai, claude };
}

/** Who the queue asks. */
const songsModel = async (): Promise<AiModel | null> => modelFor((await db.getAiSettings()).models, 'songs', await keysNow());

async function refreshUsage(): Promise<void> {
  useExplain.setState({ usage: await db.getAiUsage() });
}

async function refreshQueue(): Promise<void> {
  const rows = await db.listQueue();
  useExplain.setState({ queue: new Map(rows.map((r) => [r.songId, { state: r.state, done: r.done, total: r.total, problem: r.problem as AiProblem | null }])) });
}

async function refresh(): Promise<void> {
  const settings = await db.getAiSettings();
  const keys = await keysNow();
  const storeOk = await keyStore.canStoreKeys();
  useExplain.setState({ settings, keys, storeOk });
  await refreshUsage();
  await refreshQueue();
}

// ---- one request ----

/** The learner's Minna no Nihongo lesson, which decides what an explanation may take as known. */
const lessonNow = async (): Promise<number | null> => (await getGrammarSettings()).lesson;

/** A request as it would be sent, and the most it can cost. The estimate and the request build theirs here. */
function priced(model: AiModel, effort: Effort, lines: number, prompt: { system: string; user: string }, schema: object, name: string) {
  const maxOut = maxOutput(lines, effort);
  const call = buildCall(model, prompt, maxOut, effort, schema, name);
  return { call, worst: worstCaseUsd(model, call.body, maxOut) };
}

const linesCall = (model: AiModel, effort: Effort, lines: readonly ExplainLine[], title: string | null, lesson: number | null, style: string) =>
  priced(model, effort, lines.length, explainPrompt(lines, title, lesson, style), EXPLAIN_SCHEMA, 'explanations');

type Reply =
  /** The service answered 2xx. `usd`: what now counts toward the limit. */
  { answered: true; answer: AiAnswer; model: AiModel; usd: number } | { answered: false; problem: AiProblem; usd: number };

interface Request {
  use: AiUse;
  /** Thinks at least this hard, whatever is chosen for the use. */
  least?: Effort;
  build: (model: AiModel, effort: Effort) => ReturnType<typeof priced>;
  timeoutMs: number;
  /** What the learner still agreed to for the queue; null for a tap. */
  mostUsd: number | null;
}

/** The one way in: every request that costs money is made here. */
async function request({ use, least = EFFORTS[0], build, timeoutMs, mostUsd }: Request): Promise<Reply> {
  const no = (problem: AiProblem, usd = 0): Reply => ({ answered: false, problem, usd });
  const settings = await db.getAiSettings();
  const model = modelFor(settings.models, use, await keysNow());
  if (!model) return no((await keyStore.canStoreKeys()) ? 'no-key' : 'no-store');
  const provider = model.provider;
  const effort = EFFORTS[Math.max(EFFORTS.indexOf(settings.efforts[use]), EFFORTS.indexOf(least))];
  const { call, worst } = build(model, effort);
  if (mostUsd !== null && worst > mostUsd + 1e-9) return no('approved');
  if (!(await reachable(provider))) return no('offline');
  const reserved = await db.reserve(model, worst);
  if (!reserved.ok) return no(reserved.problem);
  // What the ledger holds for this request, as it is corrected.
  let usd = worst;
  const settle = async (to: number) => {
    await db.settle(reserved.id, to);
    usd = to;
  };
  try {
    const sent = await send(reserved.id, provider, call, timeoutMs * (effort === 'high' ? 2 : 1));
    // Nothing left the phone, or the service turned it down: nothing is charged.
    if (!sent.sent || (sent.status !== null && chargesNothing(sent.status))) await settle(0);
    if (sent.problem) return no(sent.problem, usd);
    const answer = readAnswer(provider, sent.json);
    // Without a count of what was used, the reservation stays in full.
    if (answer.usage) await settle(usedUsd(model, answer.usage));
    return { answered: true, answer, model, usd };
  } finally {
    await refreshUsage().catch(() => undefined);
  }
}

type Asked =
  /** The service answered 2xx; `found` may still be empty. */
  | { answered: true; problem: AiProblem | null; found: LineExplanation[]; usd: number }
  | { answered: false; problem: AiProblem; usd: number };

/** Explanations of `lines` in one request. */
async function ask(lines: readonly ExplainLine[], title: string | null, timeoutMs: number, use: AiUse, mostUsd: number | null): Promise<Asked> {
  const [lesson, style] = await Promise.all([lessonNow(), getExplainStyle()]);
  const reply = await request({ use, timeoutMs, mostUsd, build: (model, effort) => linesCall(model, effort, lines, title, lesson, style) });
  if (!reply.answered) return reply;
  const { answer, model, usd } = reply;
  const read = answer.text === null ? new Map<number, never>() : readExplanations(answer.text, lines, lesson);
  const createdAt = new Date().toISOString();
  const found = [...read].map(([n, r]): LineExplanation => ({ key: explainKey(lines[n].text, title), text: lines[n].text, ...r, model: model.id, createdAt }));
  return { answered: true, problem: answer.problem ?? (found.length > 0 ? null : 'bad'), found, usd };
}

async function keep(found: readonly LineExplanation[]): Promise<void> {
  if (found.length === 0) return;
  await db.saveExplanations(found);
  useExplain.setState((s) => ({ version: s.version + 1 }));
}

// ---- one line, on a tap ----

/** What is out with a request, a tap's or the queue's, so that neither pays for one the other already asked. */
const asking = new Map<string, Promise<AiProblem | null>>();

const publishBusy = () => useExplain.setState({ busy: new Set(asking.keys()) });

/** Registers `task` under `key` until it ends; the same thing asked meanwhile gets the same answer. */
function shared(key: string, task: () => Promise<AiProblem | null>): Promise<AiProblem | null> {
  const going = asking.get(key);
  if (going) return going;
  const made = (async (): Promise<AiProblem | null> => {
    try {
      return await task();
    } catch {
      return 'bad';
    } finally {
      asking.delete(key);
      publishBusy();
    }
  })();
  asking.set(key, made);
  publishBusy();
  return made;
}

/**
 * The line with the ones sung around it and its breakdown as the song has them, when the song named `title` is in the
 * library; else as it is. The same as `songWork` gives, so a tap and Prepare songs send the same.
 */
export async function withContext(line: ExplainLine, title: string | null): Promise<ExplainLine> {
  const key = explainKey(line.text, null);
  try {
    for (const { id } of (await listSongs()).filter((song) => songListName(song) === title)) {
      const loaded = await phrasesOf(id);
      const texts = loaded?.phrases.map((phrase) => phrase.text) ?? [];
      const at = texts.findIndex((text) => explainKey(text, null) === key);
      if (loaded && at >= 0) return { ...line, ...linesAround(texts, at), blocks: blocksOf(loaded.phrases[at], loaded.english) };
    }
  } catch {
    // Without them the line can still be explained.
  }
  return line;
}

/** Null when the line has its explanation now. `again` asks anew for a line that has one, and the model for difficult lines. */
export function explainLine(line: ExplainLine, title: string | null, opts?: { again?: boolean }): Promise<AiProblem | null> {
  if (!canExplain(line.text)) return Promise.resolve('bad');
  return shared(explainKey(line.text, title), async () => {
    if (!opts?.again && (await db.getExplanation(line.text, title))) return null;
    const asked = await ask([await withContext(line, title)], title, ONE_LINE_MS, opts?.again ? 'again' : 'line', null);
    if (!asked.answered) return asked.problem;
    await keep(asked.found);
    return asked.found.length > 0 ? null : (asked.problem ?? 'bad');
  });
}

// ---- a follow-up, on a tap ----

/** A follow-up's entry in `useExplain().busy` while it is out. A line's own key never starts with a line break. */
export const followBusyKey = (text: string, title: string | null, kind: FollowKind, about = ''): string =>
  `\n${explainKey(text, title)}\n${kind}\n${followAbout(kind, about) ?? ''}`;

/** Null when the follow-up is kept now. Only for a line that has its explanation; one already kept is not asked again. */
export function askFollowUp(line: ExplainLine, title: string | null, kind: FollowKind, about = ''): Promise<AiProblem | null> {
  const asked = followAbout(kind, about);
  if (!canExplain(line.text) || asked === null) return Promise.resolve('bad');
  return shared(followBusyKey(line.text, title, kind, about), async () => {
    const explanation = await db.getExplanation(line.text, title);
    if (!explanation) return 'bad';
    if ((await db.getFollowUps(line.text, title)).some((f) => f.kind === kind && f.about === asked)) return null;
    const [lesson, style] = await Promise.all([lessonNow(), getExplainStyle()]);
    const prompt = followPrompt(await withContext(line, title), title, lesson, explanation.body, kind, asked, style);
    const reply = await request({
      use: 'line',
      least: 'medium',
      timeoutMs: ONE_LINE_MS,
      mostUsd: null,
      build: (model, effort) => priced(model, effort, 1, prompt, FOLLOW_SCHEMA, 'followup'),
    });
    if (!reply.answered) return reply.problem;
    const read = reply.answer.text === null ? null : readFollowUp(reply.answer.text);
    if (!read) return reply.answer.problem ?? 'bad';
    await db.saveFollowUp({ key: explanation.key, kind, about: asked, ...read, model: reply.model.id, createdAt: new Date().toISOString() });
    useExplain.setState((s) => ({ version: s.version + 1 }));
    return null;
  });
}

// ---- songs ----

/** The song in phrases, exactly as the reels' cards word them; null when the song is gone. */
async function phrasesOf(songId: number) {
  const loaded = await loadReelSong(songId);
  if (!loaded) return null;
  const translation = await getSongTranslation(songId).catch(() => null);
  const english = isHumanTranslation(translation) ? translation?.lines : undefined;
  const [song] = await withFittingGlosses([loaded], () => english);
  return { song, english, phrases: songPhrases(song.lines, english) };
}

type Phrase = ReturnType<typeof songPhrases>[number];

/** The phrase as the app breaks it down, with the human English of it when there is one. */
const blocksOf = (phrase: Phrase, english: Readonly<Record<number, string>> | undefined) => lineBreakdown(phrase.pieces, phraseTranslation(phrase, english));

/** The song's lines still to explain; null when the song is gone. */
async function songWork(songId: number): Promise<{ title: string; lines: ExplainLine[]; total: number } | null> {
  const loaded = await phrasesOf(songId);
  if (!loaded) return null;
  const { song, english, phrases } = loaded;
  const texts = phrases.map((phrase) => phrase.text);
  // As a saved line and the reels name the song, so all three find the same explanation.
  const title = songListName(song);
  const at = new Map<string, number>();
  for (const [n, phrase] of phrases.entries()) {
    const key = explainKey(phrase.text, title);
    if (phrase.jp && !phrase.weak && canExplain(phrase.text) && !at.has(key)) at.set(key, n);
  }
  const explained = await db.getExplanations([...at.keys()]);
  const lines = [...at]
    .filter(([key]) => !explained.has(key))
    .map(([, n]): ExplainLine => ({ text: texts[n], english: phraseTranslation(phrases[n], english), ...linesAround(texts, n), blocks: blocksOf(phrases[n], english) }));
  return { title, total: at.size, lines };
}

export async function prepareEstimate(songIds: readonly number[]): Promise<{ songs: number; lines: number; worstUsd: number }> {
  const model = await songsModel();
  if (!model) throw new Error('no key');
  const effort = (await db.getAiSettings()).efforts.songs;
  const [lesson, style] = await Promise.all([lessonNow(), getExplainStyle()]);
  const seen = new Set<string>();
  let songs = 0;
  let asked = 0;
  let worstUsd = 0;
  for (const songId of songIds) {
    const work = await songWork(songId);
    // The same song added twice is asked once.
    const lines = work?.lines.filter((l) => !seen.has(explainKey(l.text, work.title))) ?? [];
    if (!work || lines.length === 0) continue;
    songs += 1;
    for (const line of lines) seen.add(explainKey(line.text, work.title));
    for (let n = 0; n < lines.length; n += MAX_BATCH) {
      worstUsd += linesCall(model, effort, lines.slice(n, n + MAX_BATCH), work.title, lesson, style).worst;
    }
    asked += lines.length;
  }
  return { songs, lines: asked, worstUsd };
}

// ---- the queue ----

/** How often each line of a song was missing from an answer. Twice, and it is left out. */
const missed = new Map<number, Map<string, number>>();
/** Missing lines are asked again in small batches: an answer cut short would only be cut again. */
const RETRY_BATCH = 5;
/**
 * What is left of the amount the learner agreed to for this run. Once a request could pass it the queue stops and asks
 * again: answers cut short and lines asked twice are not in the estimate. In memory, as a queue never survives a restart.
 */
let approvedUsd = 0;
let lastRequest = 0;
let looping = false;
/** Asked to run while already running: the loop looks once more before it ends. */
let again = false;
let wake: (() => void) | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      wake = null;
      resolve();
    }
    wake = done;
  });
}

async function pauseAll(problem: AiProblem | null): Promise<void> {
  await db.moveQueue(['waiting', 'running'], 'paused', problem);
}

/** One batch of the first waiting song. False when there is nothing more to do. */
async function step(): Promise<boolean> {
  if (AppState.currentState !== 'active') return false;
  const row = (await db.listQueue()).find((r) => r.state === 'running' || r.state === 'waiting');
  if (!row) return false;
  let work: Awaited<ReturnType<typeof songWork>>;
  try {
    work = await songWork(row.songId);
  } catch {
    // Its lyrics cannot be read: the others still go on.
    await db.moveQueue(['waiting', 'running'], 'failed', 'bad', row.songId);
    return true;
  }
  if (!work) {
    await db.removeFromQueue(row.songId);
    return true;
  }
  const misses = missed.get(row.songId) ?? new Map<string, number>();
  missed.set(row.songId, misses);
  const { title } = work;
  const keyOf = (line: ExplainLine) => explainKey(line.text, title);
  const times = (line: ExplainLine) => misses.get(keyOf(line)) ?? 0;
  const fresh = work.lines.filter((l) => times(l) === 0);
  const batch = fresh.length > 0 ? fresh.slice(0, MAX_BATCH) : work.lines.filter((l) => times(l) === 1).slice(0, RETRY_BATCH);
  const explained = work.total - work.lines.length;
  await db.setQueueProgress(row.songId, explained, work.total);
  if (batch.length === 0) {
    const nothing = work.total > 0 && explained === 0;
    await db.moveQueue(['waiting', 'running'], nothing ? 'failed' : 'done', nothing ? 'bad' : null, row.songId);
    missed.delete(row.songId);
    return true;
  }
  const wait = lastRequest + PACE_MS - Date.now();
  if (wait > 0) {
    await refreshQueue();
    await sleep(wait);
    return true;
  }
  await db.moveQueue(['waiting'], 'running', null, row.songId);
  await refreshQueue();
  // Stopped or removed while the song was being read.
  if (useExplain.getState().queue.get(row.songId)?.state !== 'running') return true;
  // A line a tap is asking for right now is left to it. From here to the registering nothing waits, so no tap slips between.
  const mine = batch.filter((line) => !asking.has(keyOf(line)));
  if (mine.length === 0) {
    await Promise.all(batch.map((line) => asking.get(keyOf(line))));
    return true;
  }
  let finish: (asked: Asked) => void = () => undefined;
  const outcome = new Promise<Asked>((resolve) => (finish = resolve));
  for (const line of mine) {
    const key = keyOf(line);
    asking.set(
      key,
      outcome.then((a) => (a.answered && a.found.some((e) => e.key === key) ? null : (a.problem ?? 'bad'))),
    );
  }
  publishBusy();
  let asked: Asked = { answered: false, problem: 'bad', usd: 0 };
  let sent: ExplainLine[] = [];
  try {
    // A tap may have finished since the song was read.
    const had = await db.getExplanations(mine.map(keyOf));
    sent = mine.filter((line) => !had.has(keyOf(line)));
    if (sent.length === 0) {
      asked = { answered: true, problem: null, found: [...had.values()], usd: 0 };
      return true;
    }
    asked = await ask(sent, title, BATCH_MS, 'songs', approvedUsd);
    approvedUsd = Math.max(0, approvedUsd - asked.usd);
    if (asked.answered) await keep(asked.found);
  } finally {
    for (const line of mine) asking.delete(keyOf(line));
    publishBusy();
    finish(asked);
  }
  lastRequest = Date.now();
  if (!asked.answered) {
    await pauseAll(asked.problem);
    return false;
  }
  const found = new Set(asked.found.map((e) => e.key));
  for (const line of sent) if (!found.has(keyOf(line))) misses.set(keyOf(line), times(line) + 1);
  // A song removed while its request was out has no row left to write to.
  await db.setQueueProgress(row.songId, explained + found.size, work.total);
  return true;
}

async function run(): Promise<void> {
  if (looping) {
    again = true;
    wake?.();
    return;
  }
  looping = true;
  useExplain.setState({ running: true });
  try {
    do {
      again = false;
      while (await step()) await refreshQueue();
    } while (again);
  } catch {
    await pauseAll('bad').catch(() => undefined);
  } finally {
    looping = false;
    useExplain.setState({ running: false });
    await refreshQueue().catch(() => undefined);
  }
}

let started: Promise<void> | null = null;

/** Once a run of the app: what a closed app left in the queue. It waits for Continue. */
function start(): Promise<void> {
  started ??= (async () => {
    await db.moveQueue(['waiting', 'running'], 'paused');
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void run();
      else wake?.();
    });
  })().catch((error: unknown) => {
    started = null;
    throw error;
  });
  return started;
}

/** Reads everything again; on the first call of a run also takes up the queue. */
export async function loadExplain(): Promise<void> {
  await start();
  await refresh();
  void run();
}

/** `mostUsd`: the highest cost the learner agreed to (`prepareEstimate`). */
export async function prepareSongs(songIds: readonly number[], mostUsd: number): Promise<void> {
  await start();
  approvedUsd = mostUsd;
  const now = Date.now();
  for (const [n, songId] of songIds.entries()) {
    missed.delete(songId);
    await db.enqueueSong(songId, new Date(now + n));
  }
  await refreshQueue();
  void run();
}

/** Stops the queue. A request already out is finished and kept: it is paid for. */
export async function pausePreparing(): Promise<void> {
  await start();
  await pauseAll(null);
  await refreshQueue();
  wake?.();
}

/** Goes on with what was stopped, for at most what the learner agreed to now. */
export async function continuePreparing(mostUsd: number): Promise<void> {
  await start();
  approvedUsd = mostUsd;
  missed.clear();
  await db.moveQueue(['paused', 'failed'], 'waiting');
  await refreshQueue();
  void run();
}

export async function dropFromQueue(songId: number): Promise<void> {
  await start();
  missed.delete(songId);
  await db.removeFromQueue(songId);
  await refreshQueue();
  wake?.();
}

// ---- keys and settings ----

/** A change to who is asked, or what it may cost, stops the queue: it goes on only when the learner says. */
export async function setAiSettings(changes: db.AiSettingsChange): Promise<void> {
  await start();
  const before = await db.getAiSettings();
  const next = await db.setAiSettings(changes);
  // Without a problem, so that nothing takes itself up again with the new choice.
  if (JSON.stringify(before) !== JSON.stringify(next)) await db.moveQueue(['waiting', 'running', 'paused'], 'paused');
  await refresh();
}

export async function saveAiKey(p: ProviderId, key: string): Promise<'ok' | 'wrong' | 'unknown' | 'other' | 'admin' | 'shape' | 'no-store'> {
  await start();
  const looks = keyLooksWrong(p, key);
  if (looks) return looks;
  if (!(await keyStore.canStoreKeys())) return 'no-store';
  const checked = await checkKey(p, key.trim());
  if (checked === 'wrong') return 'wrong';
  const before = await songsModel();
  if (!(await keyStore.saveKey(p, key))) return 'no-store';
  // Another service for the songs has another price: the queue goes on only when the learner says.
  if ((await songsModel()) !== before) await db.moveQueue(['waiting', 'running', 'paused'], 'paused');
  await refresh();
  return checked;
}

export async function removeAiKey(p: ProviderId): Promise<void> {
  await start();
  if ((await songsModel())?.provider === p) await db.moveQueue(['waiting', 'running', 'paused'], 'paused');
  await keyStore.removeKey(p);
  await refresh();
}

const NAMES: Record<ProviderId, string> = { claude: 'Claude', openai: 'ChatGPT' };

export function problemText(p: AiProblem, provider: ProviderId): string {
  const name = NAMES[provider];
  const texts: Record<AiProblem, string> = {
    offline: `Can’t reach ${name}.`,
    key: `${name} didn’t accept the key.`,
    busy: `${name} is busy. Try again in a minute.`,
    limit: `${name}’s own limit is reached.`,
    quota: `The ${name} account has no credit.`,
    refused: `${name} wouldn’t explain this line.`,
    cut: 'The answer was cut short.',
    bad: `${name} sent no usable answer.`,
    server: `${name} has a problem. Try again later.`,
    timeout: `${name} took too long.`,
    budget: 'This month’s limit is reached.',
    approved: 'The amount you agreed to is used up.',
    today: 'Today’s limit is reached.',
    'no-key': 'Add an API key first.',
    'no-store': 'This build can’t keep a key.',
  };
  return texts[p];
}
