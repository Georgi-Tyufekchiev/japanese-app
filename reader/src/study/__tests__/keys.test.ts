import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { STUDY_SHORTCUTS, VIDEO_SHORTCUTS } from '../../ui/shortcuts';

const SRC = join(__dirname, '..', '..');
/** The pages of Study; the overlay and the local video have their own key maps. */
const FOLDERS = ['study', 'daily', 'ink', 'text', 'ui'];

const sources = FOLDERS.flatMap((folder) =>
  (readdirSync(join(SRC, folder), { recursive: true }) as string[])
    .map((name) => name.replaceAll('\\', '/'))
    .filter((name) => /\.tsx?$/.test(name) && !name.includes('__tests__'))
    .map((name) => ({ name: `${folder}/${name}`, code: readFileSync(join(SRC, folder, name), 'utf8') })),
);

/** Every key name the code compares a pressed key with: `event.key === 'x'`, `key !== 'x'`, `k === 'x'`. */
const handled = sources.flatMap(({ name, code }) =>
  [...code.matchAll(/\b(?:event\.key(?:\.toLowerCase\(\))?|e\.key|key|k) [!=]== '([^']*)'/g)]
    // `key` also names things that are not keys (a field, a list): only key names count.
    .filter(([, key]) => key.length === 1 || /^(Arrow|Enter|Escape|Tab|Backspace|Delete|Home|End|Page|enter|escape|backspace|delete)/.test(key))
    .map(([, key]) => ({ name, key: key.toLowerCase() })),
);

const listed = [...STUDY_SHORTCUTS, VIDEO_SHORTCUTS].flatMap((g) => g.items.flatMap((i) => i.keys.map((c) => c.join('+'))));

describe('the keys', () => {
  it('are three short groups, each key listed once', () => {
    expect([...STUDY_SHORTCUTS, VIDEO_SHORTCUTS].map((g) => g.title)).toEqual(['Everywhere in Study', 'In a round', 'On a video or song']);
    const study = listed.slice(0, STUDY_SHORTCUTS.flatMap((g) => g.items.flatMap((i) => i.keys)).length);
    expect(new Set(study).size).toBe(study.length);
    expect(listed.filter((c) => c.includes('+'))).toEqual(['Ctrl+K']);
  });

  it('are the only ones Study’s code listens for', () => {
    // Besides the list: Ctrl+A (the system's select all), Tab held inside the palette, Backspace in the crossword's field.
    const allowed: Record<string, RegExp> = { a: /^study\/words\//, tab: /CommandPalette/, backspace: /CrosswordScreen/ };
    const everywhere = ['escape', 'enter', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', '?', 'k', 'u', 'p', '1', '3'];
    const hidden = handled.filter(({ name, key }) => !everywhere.includes(key) && !allowed[key]?.test(name));
    expect(hidden).toEqual([]);
    // Ctrl+K is the only k.
    expect(handled.filter((h) => h.key === 'k').every((h) => /CommandPalette/.test(h.name))).toBe(true);
  });

  it('have no modifier but Ctrl+K: none acts on Ctrl+Enter or Ctrl+Z', () => {
    for (const { name, code } of sources) {
      expect(`${name}: ${/'Enter' && \(?[\w.]*(ctrlKey|metaKey)/.test(code)}`).toBe(`${name}: false`);
      expect(`${name}: ${/<kbd>(Ctrl\+Enter|⌫|Del|Home|End|Backspace|Tab|[FHORGSMBTV])<\/kbd>/.test(code)}`).toBe(`${name}: false`);
    }
  });
});
