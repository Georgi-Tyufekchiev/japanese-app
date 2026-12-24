// Reference logic for the future phone importer. No database or application dependencies.
// A payload is untrusted. Its ONLY authority is an optional AI display hint or a veto on a question.
import { createHash } from 'node:crypto';
const hash = (data) => createHash('sha256').update(JSON.stringify(data), 'utf8').digest('hex');
export const songKey = (source, lines) => hash(['jp-song-v1', source, lines.map((s) => s.normalize('NFC'))]);
export const contextKey = (lines, i) =>
  hash(['jp-context-v1', ...[i - 1, i, i + 1].map((n) => lines[n]?.normalize('NFC') ?? null)]);
const digest = (x) => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
function requireValid(value) {
  if (!value) throw Error('Invalid offline analysis');
}
function shape(x, keys) {
  requireValid(
    x &&
      typeof x === 'object' &&
      !Array.isArray(x) &&
      Object.keys(x).sort().join('|') === keys.slice().sort().join('|') &&
      keys.every((k) => Object.hasOwn(x, k)),
  );
}
export function validatePack(json, local) {
  requireValid(typeof json === 'string' && Buffer.byteLength(json) <= 512 * 1024);
  const p = JSON.parse(json);
  shape(p, ['schema', 'song', 'dictionary', 'parser', 'profile', 'rows']);
  requireValid(p.schema === 1 && p.song === songKey(local.source, local.lines));
  requireValid(
    p.dictionary === local.dictionary && p.parser === local.parser && digest(p.profile) && local.profiles.has(p.profile),
  );
  requireValid(Array.isArray(p.rows) && p.rows.length > 0 && p.rows.length <= Math.min(1000, local.lines.length));
  const result = new Map();
  for (const row of p.rows) {
    shape(row, ['index', 'context', 'english', 'withhold']);
    const i = row.index;
    requireValid(Number.isSafeInteger(i) && i >= 0 && i < local.lines.length && !result.has(i));
    requireValid(row.context === contextKey(local.lines, i));
    requireValid(
      row.english === null ||
        (typeof row.english === 'string' &&
          row.english.length <= 200 &&
          /[a-zA-Z]/.test(row.english) &&
          !/[\p{Cc}\p{Cf}\p{Cs}\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}<>]/u.test(row.english)),
    );
    requireValid(typeof row.withhold === 'boolean');
    result.set(i, Object.freeze({ text: row.english, provenance: 'pc-ai', withhold: row.withhold }));
  }
  return result; // stage this only after the entire pack passes
}
// The parent app supplies local evidence. No incoming field may establish eligibility.
export function meaningAllowed(evidence, hint) {
  return (
    evidence.baselineAllowed === true &&
    evidence.exactVersion === true &&
    evidence.conflict === false &&
    evidence.labelMatchesSense === true &&
    (evidence.sourceReviewed === true || evidence.validatedClass === true) &&
    hint?.withhold !== true
  );
}
export function displayEnglish(human, hint, apple) {
  if (human?.trim()) return { text: human, source: 'human' };
  if (hint?.text) return { text: hint.text, source: 'pc-ai', mark: '✦' };
  if (apple?.trim()) return { text: apple, source: 'apple', mark: '✦' };
  return null;
}
