import { stripTags } from '../subtitles/common';
import { openZip, ZipError, type Zip } from './zip';

/**
 * An EPUB's text (docs/pc-sources.md V10): the container names the package file, the package file's spine gives the
 * chapters in reading order, and each chapter's XHTML becomes plain paragraphs. No DOM is needed (an EPUB's XHTML is
 * well formed), so this runs the same in tests as in the page. Furigana (`<rt>`) are left out of the text, which keeps
 * the base text whole for the breakdown. Images, styles and scripts are never read.
 */
export interface EpubChapter {
  /** The first heading, else the first line, else "Chapter N". */
  title: string;
  text: string;
}

export interface EpubBook {
  title: string;
  chapters: EpubChapter[];
}

export class EpubError extends Error {}

/** A book's chapters are read until this much text is held (each chapter is opened on its own, cut to the reader's budget). */
const MAX_BOOK_CHARS = 3_000_000;
const MAX_CHAPTERS = 500;

const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;
const BLOCKS = /<\/?(?:p|div|br|h[1-6]|li|ul|ol|tr|table|blockquote|section|article|header|footer|figure|figcaption|pre|hr|dt|dd)\b[^>]*>/gi;

/** A chapter's XHTML as paragraphs separated by newlines. */
export function htmlToText(html: string): string {
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  const text = stripTags(
    body
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|rt|rp|head)\b[\s\S]*?<\/\1>/gi, '')
      // Source line breaks are not paragraph breaks: whitespace folds, and goes between two Japanese characters.
      .replace(/\s+/g, ' ')
      .replace(BLOCKS, '\n'),
  );
  return text
    .normalize('NFC')
    .split('\n')
    .map((line) => line.replace(/(?<=[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}。、！？」』）]) (?=[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}「『（])/gu, '').trim())
    .filter((line) => line !== '')
    .join('\n');
}

/** Attribute `name` of a tag's text. */
const attribute = (tag: string, name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(1).find((v) => v !== undefined);

/** A path inside the zip: `href` from the package file's folder, `..` and `.` resolved, %-escapes and the fragment dropped. */
export function resolvePath(base: string, href: string): string {
  let decoded = href.split('#')[0];
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Not escaped: used as it is.
  }
  const parts = (base ? base.split('/') : []).concat(decoded.split('/'));
  const out: string[] = [];
  for (const part of parts) {
    if (part === '..') out.pop();
    else if (part !== '.' && part !== '') out.push(part);
  }
  return out.join('/');
}

const utf8 = (bytes: Uint8Array) => new TextDecoder('utf-8').decode(bytes).replace(/^﻿/, '');

async function readEntry(zip: Zip, name: string): Promise<string | null> {
  const bytes = await zip.read(name);
  return bytes ? utf8(bytes) : null;
}

/** The book in `blob`; throws an `EpubError` (or a `ZipError`) with a message for the learner. */
export async function readEpub(blob: Blob): Promise<EpubBook> {
  const zip = await openZip(blob);
  const container = await readEntry(zip, 'META-INF/container.xml');
  const packagePath = container && attribute(/<rootfile\b[^>]*>/i.exec(container)?.[0] ?? '', 'full-path');
  if (!packagePath) throw new EpubError('This is not a readable EPUB (no package file).');
  const opf = await readEntry(zip, packagePath);
  if (!opf) throw new EpubError('This is not a readable EPUB (the package file is missing).');
  const folder = packagePath.includes('/') ? packagePath.slice(0, packagePath.lastIndexOf('/')) : '';

  const manifest = new Map<string, { href: string; type: string }>();
  for (const tag of opf.match(/<item\b[^>]*>/gi) ?? []) {
    const id = attribute(tag, 'id');
    const href = attribute(tag, 'href');
    if (id && href) manifest.set(id, { href, type: attribute(tag, 'media-type') ?? '' });
  }
  const spine = (opf.match(/<itemref\b[^>]*>/gi) ?? []).map((tag) => attribute(tag, 'idref')).filter((id): id is string => !!id);
  if (spine.length === 0) throw new EpubError('This EPUB has no chapters.');
  const title = stripTags(/<dc:title\b[^>]*>([\s\S]*?)<\/dc:title>/i.exec(opf)?.[1] ?? '').trim();

  const chapters: EpubChapter[] = [];
  let total = 0;
  for (const idref of spine) {
    const item = manifest.get(idref);
    if (!item || !/x?html/i.test(item.type) || chapters.length >= MAX_CHAPTERS || total > MAX_BOOK_CHARS) continue;
    const html = await readEntry(zip, resolvePath(folder, item.href));
    if (!html) continue;
    const text = htmlToText(html);
    // Covers, tables of contents in Latin letters, copyright pages: nothing to read.
    if (!JAPANESE.test(text)) continue;
    total += text.length;
    const heading = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(html)?.[1];
    const named = heading ? htmlToText(heading).replace(/\n/g, ' ').trim() : '';
    chapters.push({ title: (named || text.split('\n')[0]).slice(0, 60), text });
  }
  if (chapters.length === 0) throw new EpubError('No Japanese text was found in this EPUB.');
  return { title: title || 'EPUB', chapters };
}

export const isEpubName = (name: string) => /\.epub$/i.test(name);

export { ZipError };
