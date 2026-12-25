import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

/**
 * The learner's rule (18 November 2026): the AI never starts translating by itself, because the model takes 7 to 18 GB of
 * memory. This reads the sources and fails if a request to Ollama could be made without a click.
 */
const root = resolve(import.meta.dirname, '../../..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' || name === 'node_modules' ? [] : sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}
const files = [...sources(join(root, 'src')), ...sources(join(root, 'entrypoints'))].map((path) => ({
  name: relative(root, path).replace(/\\/g, '/'),
  text: readFileSync(path, 'utf8'),
}));
const using = (needle: string) => files.filter((f) => f.text.includes(needle)).map((f) => f.name).sort();
const text = (name: string) => files.find((f) => f.name === name)!.text;

describe('nothing asks the model without a click', () => {
  it('only the background script calls Ollama, through ollama.ts', () => {
    expect(using('OLLAMA_URL')).toEqual(['src/ai/ollama.ts', 'src/ai/translate.ts']);
    expect(using('ollama.run(')).toEqual(['src/ai/background.ts', 'src/ai/song/job.ts']);
    expect(using("'/api/chat'")).toEqual(['src/ai/background.ts', 'src/ai/song/job.ts']);
  });

  it('a song is prepared only from the port’s start message', () => {
    expect(using('createSongJobs(')).toEqual(['src/ai/song/background.ts', 'src/ai/song/job.ts']);
    const wiring = text('src/ai/song/background.ts');
    const runs = [...wiring.matchAll(/jobs\(\)\s*\.run\(/g)].map((m) => m.index!);
    expect(runs).toHaveLength(1);
    const before = wiring.slice(0, runs[0]);
    // Inside the port's message listener, past every other kind of message; nothing at connect or start-up.
    expect(before).toContain('port.onMessage.addListener');
    expect(before).toContain("message.type === 'confirm'");
    expect(wiring).not.toMatch(/onInstalled|onStartup|alarms/);
    const entry = text('entrypoints/background.ts');
    expect([...entry.matchAll(/watchSongPort\(|answerSongMessage\(/g)]).toHaveLength(2);
    expect(entry).not.toContain('song/job');
  });

  it('the page opens the song port only in client.ts, and starts only from a click', () => {
    expect(using('runtime.connect({ name: SONG_PREP_PORT')).toEqual(['src/ai/song/client.ts']);
    expect(using('startPreparation(')).toEqual(['src/ai/song/PrepareSong.tsx', 'src/ai/song/client.ts']);
    // Its one definition; nothing else in client.ts calls it.
    expect([...text('src/ai/song/client.ts').matchAll(/startPreparation\(/g)]).toHaveLength(1);
    const view = text('src/ai/song/PrepareSong.tsx');
    const calls = [...view.matchAll(/startPreparation\(/g)];
    expect(calls.length).toBeGreaterThan(0);
    expect([...view.matchAll(/onClick=\{\(\) => startPreparation\(/g)]).toHaveLength(calls.length);
    for (const effect of view.match(/useEffect\([\s\S]*?\n {2}\}, \[/g) ?? []) expect(effect).not.toContain('startPreparation');
    expect(text('src/ai/song/usePrepared.ts')).not.toContain('startPreparation');
  });

  // The one exception the learner allows (25 December 2026): their tap on the phone, which reaches the PC as a `want`.
  it('the only run without a click on the PC is for a song asked for on the phone', () => {
    const runs = files.flatMap((f) => [...f.text.matchAll(/jobs\(\)\s*\.run\(/g)].map(() => f.name)).sort();
    expect(runs).toEqual(['src/ai/song/background.ts', 'src/ai/song/phonePort.ts']);

    // In the background: only past the `start` check of the port's message listener, on our offscreen document's port.
    const port = text('src/ai/song/phonePort.ts');
    const calls = [...port.matchAll(/(?<!function )translate\(/g)];
    expect(calls).toHaveLength(1);
    const before = port.slice(0, calls[0].index);
    expect(before.lastIndexOf("message?.type !== 'start'")).toBeGreaterThan(before.lastIndexOf('port.onMessage.addListener'));
    expect(before).toContain('!fromOffscreen(port.sender)');

    // The port is opened only by the offscreen document's queue.
    expect(using('SONG_PHONE_PORT')).toEqual(['entrypoints/offscreen/main.ts', 'src/ai/song/phoneMessages.ts', 'src/ai/song/phonePort.ts']);
    expect(text('entrypoints/offscreen/main.ts')).toContain('createPhoneQueue({ connect: () => browser.runtime.connect({ name: SONG_PHONE_PORT }) })');
    expect(using('createPhoneQueue(')).toEqual(['entrypoints/offscreen/main.ts', 'src/ai/song/phoneQueue.ts']);

    // The queue holds only what a `want` gave it, and that comes only from the link's read of the phone's message.
    const queue = text('src/ai/song/phoneQueue.ts');
    expect([...queue.matchAll(/\bwanted = /g)]).toHaveLength(1);
    expect(queue.indexOf('wanted = songs')).toBeGreaterThan(queue.indexOf('message({ songs }: SongsFromPhone)'));
    expect(using('songs?.message(')).toEqual(['src/link/client.ts']);
    expect(text('src/link/client.ts')).toContain('readFromPhone(message.songs)');

    // Nothing at start-up, install or an alarm.
    for (const wiring of [port, queue]) expect(wiring).not.toMatch(/onInstalled|onStartup|alarms/);
  });

  it('a song’s phone file is made and saved only from a click', () => {
    expect(using('exportPrepared(')).toEqual(['src/ai/song/PrepareSong.tsx', 'src/ai/song/client.ts']);
    const view = text('src/ai/song/PrepareSong.tsx');
    // Asked and downloaded inside `save`, which only the button calls.
    expect([...view.matchAll(/exportPrepared\(|downloadText\(/g)]).toHaveLength(2);
    expect([...view.matchAll(/phone\.save\(/g)]).toHaveLength(1);
    expect(view).toContain('onClick={() => void phone.save()}');
    for (const effect of view.match(/useEffect\([\s\S]*?\n {2}\}, \[/g) ?? []) expect(effect).not.toContain('save(');
  });

  it('there is no warm-up request any more', () => {
    expect(using('ai-warm')).toEqual([]);
    expect(using('AI_WARM_MESSAGE')).toEqual([]);
    expect(using('useAiWarm')).toEqual([]);
  });

  it('a translation is requested only from a click handler, a batch started by one, or the background script', () => {
    expect(using('AI_TRANSLATE_MESSAGE')).toEqual(['entrypoints/background.ts', 'src/ai/prepare.ts', 'src/ai/translate.ts', 'src/ai/useAiTranslation.ts']);
    // prepareLines is called from start(), which only the button's click calls.
    expect(using('prepareLines(')).toEqual(['src/ai/prepare.ts', 'src/ai/usePrepareSong.ts']);
    const batch = text('src/ai/usePrepareSong.ts');
    expect(batch.slice(0, batch.indexOf('const start = useCallback'))).not.toContain('prepareLines(');
  });

  it('the line card’s hook sends its request only from `ask`, never from an effect', () => {
    const hook = text('src/ai/useAiTranslation.ts');
    const sends = [...hook.matchAll(/sendMessage\(\{ type: AI_TRANSLATE_MESSAGE/g)].map((m) => m.index!);
    expect(sends).toHaveLength(1);
    const before = hook.slice(0, sends[0]);
    expect(before.lastIndexOf('const ask = useCallback(')).toBeGreaterThan(before.lastIndexOf('useEffect('));
  });

  it('the two components that show the buttons only wire them to onClick', () => {
    expect(text('src/ai/LineTranslation.tsx')).not.toContain('useEffect');
    expect(text('src/ai/TranslateLines.tsx')).not.toContain('useEffect');
    expect(text('src/ai/LineTranslation.tsx')).toContain('onClick={ai.ask}');
    expect(text('src/ai/TranslateLines.tsx')).toContain('onClick={onStart}');
  });
});
