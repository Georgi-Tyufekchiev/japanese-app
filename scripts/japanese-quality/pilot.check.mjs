import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('pilot runs against a fake loopback API, with separate sampling for translation', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'onigi-test-')),
    cwd = process.cwd(),
    original = globalThis.fetch,
    argv = process.argv;
  const tag = { name: 'test:local', digest: 'abc', size: 10 };
  let calls = 0;
  try {
    process.chdir(dir);
    process.argv = ['node', 'pilot.mjs', tag.name, '--gemma-sampling', '--repeats', '2'];
    globalThis.fetch = async (url, options) => {
      assert.equal(new URL(url).origin, 'http://127.0.0.1:11434');
      assert.equal(options.redirect, 'error');
      const r = (x) => Response.json(x);
      switch (new URL(url).pathname) {
        case '/api/tags':
          return r({ models: [tag] });
        case '/api/version':
          return r({ version: 'test' });
        case '/api/ps':
          return r({ models: [{ ...tag, size_vram: 5, context_length: 4096 }] });
        case '/api/show':
          return r({ template: 'test', details: { quantization_level: 'test' } });
        case '/api/chat': {
          const q = JSON.parse(options.body),
            t = JSON.parse(q.messages[1].content);
          assert.equal(q.options.temperature, t.target ? 0 : 1);
          if (!t.target) assert.deepEqual(Object.keys(t), ['text']);
          assert.equal(q.model, tag.name);
          calls++;
          return r({
            done: true,
            message: { content: JSON.stringify(t.target ? { choice: 'abstain' } : { translation: 'Example.' }) },
          });
        }
        default:
          assert.fail('unexpected URL');
      }
    };
    await import('./pilot.mjs');
    const result = JSON.parse(await readFile(join(dir, (await readdir(dir))[0]), 'utf8'));
    assert.equal(calls, 108);
    assert.equal(result.summary.tally.abstained, 32);
    assert.equal(result.summary.tally['correct-abstention'], 4);
    assert.equal(result.summary.decisionsChangedAcrossRepeats, 0);
    assert.equal(result.placement.vramBytes, 5);
  } finally {
    process.argv = argv;
    globalThis.fetch = original;
    process.chdir(cwd);
    await rm(dir, { recursive: true, force: true });
  }
});
