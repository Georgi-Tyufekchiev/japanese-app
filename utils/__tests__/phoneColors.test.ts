import { Colors as Shared, withAlpha, accentFill, type FillAccent, type ThemeColors } from '../../constants/colors';
import { jlptColor, jlptTextColor, leitnerColor, leitnerTextColor, PhoneColors } from '../../constants/phoneColors';

/** WCAG 2.x contrast of two #RRGGBB colours. */
function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, c] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * c;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `withAlpha(color, …)` drawn over an opaque colour, as a chip does. */
function composite(over: string, under: string): string {
  const alpha = parseInt(over.slice(7, 9), 16) / 255;
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5].map((i) => Math.round(channel(over, i) * alpha + channel(under, i) * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
}

const MIN = 4.5;
const dark = PhoneColors.dark;
const SOFT: [keyof ThemeColors, keyof ThemeColors][] = [
  ['indigoText', 'indigoSoft'],
  ['sageText', 'sageSoft'],
  ['vermilionText', 'vermilionSoft'],
  ['amberText', 'amberSoft'],
];
const LEVELS = [1, 2, 3, 4, 5] as const;
const STATUSES = [null, 1, 2, 3, 4, 5] as const;
const ACCENTS: FillAccent[] = ['indigo', 'sage', 'vermilion', 'amber'];

describe('the phone palette', () => {
  it('keeps the shared light mode as it is', () => {
    expect(PhoneColors.light).toEqual(Shared.light);
  });

  it('reads: text on the page, a surface and every soft tint', () => {
    for (const on of ['background', 'surface', 'indigoSoft', 'sageSoft', 'vermilionSoft', 'amberSoft'] as const) {
      expect(contrast(dark.text, dark[on])).toBeGreaterThanOrEqual(MIN);
      expect(contrast(dark.textSecondary, dark[on])).toBeGreaterThanOrEqual(MIN);
    }
  });

  it('reads: every text shade on the page, a surface, indigoSoft and its own soft', () => {
    for (const [shade, soft] of SOFT) {
      for (const on of ['background', 'surface', 'indigoSoft', soft] as (keyof ThemeColors)[]) {
        expect(contrast(dark[shade], dark[on])).toBeGreaterThanOrEqual(MIN);
      }
    }
  });

  it('reads: ink on every fill', () => {
    for (const accent of ACCENTS) {
      const { fill, foreground } = accentFill(dark, accent);
      expect(contrast(foreground, fill)).toBeGreaterThanOrEqual(MIN);
    }
    for (const color of [...LEVELS.map((l) => jlptColor(l, true)), ...STATUSES.map((s) => leitnerColor(s, true))]) {
      expect(contrast(dark.onMidtone, color)).toBeGreaterThanOrEqual(MIN);
      expect(contrast(dark.onAccent, color)).toBeGreaterThanOrEqual(MIN);
    }
  });

  it('gives an input or choice outline 3:1 against a surface', () => {
    expect(contrast(dark.textSecondary, dark.surface)).toBeGreaterThanOrEqual(3);
  });

  it('reads JLPT and status names on the page, a surface and their 16% tint', () => {
    const cases = [
      ...LEVELS.map((l) => [jlptTextColor(l, true), jlptColor(l, true)]),
      ...STATUSES.map((s) => [leitnerTextColor(s, true), leitnerColor(s, true)]),
    ];
    for (const [text, color] of cases) {
      expect(contrast(text, dark.background)).toBeGreaterThanOrEqual(MIN);
      expect(contrast(text, dark.surface)).toBeGreaterThanOrEqual(MIN);
      expect(contrast(text, composite(withAlpha(color, 0.16), dark.surface))).toBeGreaterThanOrEqual(MIN);
    }
  });

  it('keeps every level and status distinct, with no red and no level borrowing a box', () => {
    const levels = LEVELS.map((l) => jlptColor(l, true));
    const statuses = STATUSES.map((s) => leitnerColor(s, true));
    expect(new Set(levels).size).toBe(levels.length);
    expect(new Set(statuses).size).toBe(statuses.length);
    for (const color of [...levels, ...statuses]) expect([dark.vermilion, dark.vermilionText]).not.toContain(color);
    const boxes = new Set([...statuses, ...STATUSES.map((s) => leitnerTextColor(s, true))]);
    for (const level of LEVELS) {
      for (const color of [jlptColor(level, true), jlptTextColor(level, true)]) {
        expect([dark.sage, dark.sageText, dark.amber]).not.toContain(color);
        expect(boxes.has(color)).toBe(false);
      }
    }
  });
});
