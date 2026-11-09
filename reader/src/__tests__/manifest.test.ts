import { describe, expect, it } from 'vitest';

import config from '../../wxt.config';

/**
 * The permissions Onigi Reader may ask for so far, each with its reason in docs/pc-reader.md 10.1. Adding one
 * here means adding its reason there first.
 */
const ALLOWED_PERMISSIONS = ['storage', 'unlimitedStorage', 'offscreen', 'alarms', 'scripting', 'activeTab', 'tabCapture'];

/** "Any page" (pc-reader.md 4.8, 10.1): every site, but only as an optional permission the learner grants and can remove. */
const ALLOWED_OPTIONAL_HOSTS = ['https://*/*', 'http://*/*'];

/** The sites content scripts may run on (pc-reader.md 10.1: the video sites by name, never <all_urls>). */
const ALLOWED_SITES = ['*://www.youtube.com/*', '*://www.netflix.com/*', '*://music.apple.com/*'];

/** The sites the extension itself may fetch from (the background script), by name. */
const ALLOWED_HOSTS = ['https://lrclib.net/*', 'http://127.0.0.1:11434/*'];

const contentScripts = import.meta.glob<{ default: { matches?: string[]; registration?: string; world?: string } }>(
  ['../../entrypoints/*.content.ts', '../../entrypoints/*.content/index.tsx'],
  { eager: true },
);

describe('the manifest (pc-reader.md 10.1)', () => {
  const manifest = config.manifest as Record<string, unknown>;

  it('asks only for the permissions with a reason', () => {
    expect(manifest.permissions).toEqual(ALLOWED_PERMISSIONS);
    expect(manifest.optional_permissions).toBeUndefined();
  });

  it('reaches no website beyond its content scripts, and lets none reach it', () => {
    expect(manifest.host_permissions).toEqual(ALLOWED_HOSTS);
    expect(manifest.optional_host_permissions).toEqual(ALLOWED_OPTIONAL_HOSTS);
    expect(manifest.externally_connectable).toBeUndefined();
    expect(manifest.web_accessible_resources).toBeUndefined();
    expect(manifest.content_scripts).toBeUndefined();
  });

  it('runs content scripts only on the named video sites', () => {
    const entries = Object.entries(contentScripts).filter(([, module]) => module.default.registration !== 'runtime');
    expect(entries.length).toBeGreaterThan(0);
    for (const [file, module] of entries) {
      for (const match of module.default.matches ?? []) expect(ALLOWED_SITES, file).toContain(match);
    }
  });

  it('keeps the any-page scripts out of the manifest: registered at run time, with no matches of their own', () => {
    // WXT turns a runtime script's `matches` into host permissions up front, which "any page" must never be.
    const runtime = Object.entries(contentScripts).filter(([, module]) => module.default.registration === 'runtime');
    expect(runtime.map(([file]) => file.split('/').pop()).sort()).toEqual(['bootstrap.content.ts', 'index.tsx']);
    for (const [file, module] of runtime) expect(module.default.matches, file).toBeUndefined();
  });

  it('allows no remote or evaluated code, only WebAssembly for SQLite', () => {
    expect(manifest.content_security_policy).toEqual({
      extension_pages: "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
    });
  });
});
