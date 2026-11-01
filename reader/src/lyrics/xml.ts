import { LyricsError } from './types';

/** An element of a TTML file; names and attributes are kept without their prefix (`itunes:timing` is `timing`). */
export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: (XmlElement | string)[];
}

const MAX_DEPTH = 64;
const TOKEN =
  /<!--[\s\S]*?-->|<!\[CDATA\[([\s\S]*?)\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE[^>]*>|<(\/?)([^\s/>]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/gi;
const ATTRIBUTE = /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITY = /&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi;

const local = (name: string) => name.slice(name.lastIndexOf(':') + 1);

function decode(text: string): string {
  return text.replace(ENTITY, (whole, body: string) => {
    const key = body.toLowerCase();
    if (key[0] === '#') {
      const code = key[1] === 'x' ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[key] ?? whole;
  });
}

/**
 * A small XML reader for TTML (no DOM, so it runs in a content script, the service worker and the tests alike): the
 * root element, with entities decoded. Anything unclosed or too deeply nested is refused.
 */
export function parseXml(source: string): XmlElement {
  const root: XmlElement = { name: '#document', attrs: {}, children: [] };
  const stack: XmlElement[] = [root];
  for (const match of source.matchAll(TOKEN)) {
    const [, cdata, closing, rawName, rawAttrs, selfClosing, text] = match;
    const top = stack[stack.length - 1];
    if (cdata !== undefined) top.children.push(cdata);
    else if (text !== undefined) top.children.push(decode(text));
    else if (rawName) {
      if (closing) {
        if (stack.length === 1 || stack[stack.length - 1].name !== local(rawName)) throw new LyricsError('These lyrics are not valid TTML.');
        stack.pop();
        continue;
      }
      const attrs: Record<string, string> = {};
      for (const attribute of rawAttrs.matchAll(ATTRIBUTE)) attrs[local(attribute[1])] = decode(attribute[2] ?? attribute[3]);
      const element: XmlElement = { name: local(rawName), attrs, children: [] };
      top.children.push(element);
      if (!selfClosing) {
        if (stack.length > MAX_DEPTH) throw new LyricsError('These lyrics are nested too deeply.');
        stack.push(element);
      }
    }
  }
  if (stack.length !== 1) throw new LyricsError('These lyrics are not valid TTML.');
  const first = root.children.find((c): c is XmlElement => typeof c !== 'string');
  if (!first) throw new LyricsError('These lyrics are not valid TTML.');
  return first;
}

export const elementsOf = (element: XmlElement, name: string): XmlElement[] =>
  element.children.filter((c): c is XmlElement => typeof c !== 'string' && c.name === name);

/** The first descendant with this name, searching depth first. */
export function findElement(element: XmlElement, name: string): XmlElement | null {
  for (const child of element.children) {
    if (typeof child === 'string') continue;
    if (child.name === name) return child;
    const inner = findElement(child, name);
    if (inner) return inner;
  }
  return null;
}

/** All the text inside an element. */
export const textOf = (element: XmlElement): string =>
  element.children.map((c) => (typeof c === 'string' ? c : c.name === 'br' ? '\n' : textOf(c))).join('');
