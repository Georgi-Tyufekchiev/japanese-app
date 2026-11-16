import { Colors, jlptColor, leitnerColor, type ThemeColors } from '../../constants/colors';

/** WCAG 2.x relative luminance and contrast ratio of two #RRGGBB colours. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const MIN = 4.5;
const MODES = ['light', 'dark'] as const;

// docs/pc-design-review.md T5: meaning colours were under 4.5:1 as small text. Each text shade is held against the
// background, the surface and its own soft tint, in both themes.
const SHADES: [keyof ThemeColors, keyof ThemeColors][] = [
  ['indigoText', 'indigoSoft'],
  ['sageText', 'sageSoft'],
  ['vermilionText', 'vermilionSoft'],
  ['amberText', 'amberSoft'],
];

describe('text shades of the meaning colours', () => {
  for (const mode of MODES) {
    for (const [shade, soft] of SHADES) {
      for (const on of ['background', 'surface', soft] as (keyof ThemeColors)[]) {
        it(`${mode}: ${shade} on ${on} is at least ${MIN}:1`, () => {
          expect(contrast(Colors[mode][shade], Colors[mode][on])).toBeGreaterThanOrEqual(MIN);
        });
      }
    }
  }

  it('light: the pairs T5 named failed before and pass now', () => {
    const c = Colors.light;
    expect(contrast(c.sage, c.surface)).toBeLessThan(MIN); // sage kun readings, 3.11
    expect(contrast(c.vermilion, c.surface)).toBeLessThan(MIN); // "Missed", 3.85
    expect(contrast(c.indigo, c.indigoSoft)).toBeLessThan(MIN); // the rail's active item, 4.45
    expect(contrast(c.sageText, c.surface)).toBeGreaterThanOrEqual(MIN);
    expect(contrast(c.vermilionText, c.surface)).toBeGreaterThanOrEqual(MIN);
    expect(contrast(c.indigoText, c.indigoSoft)).toBeGreaterThanOrEqual(MIN);
  });

  it('dark: the rail’s active item failed before and passes now', () => {
    const c = Colors.dark;
    expect(contrast(c.indigo, c.indigoSoft)).toBeLessThan(MIN); // 3.93
    expect(contrast(c.indigoText, c.indigoSoft)).toBeGreaterThanOrEqual(MIN);
  });

  it('the dark ink on the mid-tone fills passes where white did not', () => {
    // White on Strong's teal (3.07) and on N5 / Mastered sage (3.16), light theme.
    for (const fill of [leitnerColor(4, false), jlptColor(4, false), jlptColor(5, false), leitnerColor(5, false)]) {
      expect(contrast(Colors.light.onAccent, fill)).toBeLessThan(MIN);
      expect(contrast(Colors.light.onMidtone, fill)).toBeGreaterThanOrEqual(MIN);
    }
    for (const fill of [leitnerColor(4, true), jlptColor(4, true), jlptColor(5, true), leitnerColor(5, true)]) {
      expect(contrast(Colors.dark.onMidtone, fill)).toBeGreaterThanOrEqual(MIN);
    }
  });

  it('keeps the fills as they were', () => {
    expect(Colors.light.indigo).toBe('#3E63DD');
    expect(Colors.light.sage).toBe('#30A46C');
    expect(Colors.light.vermilion).toBe('#E5484D');
    expect(Colors.light.amber).toBe('#C27C0E');
    expect(Colors.dark.indigo).toBe('#5B7CF0');
    expect(Colors.dark.amber).toBe('#FFB224');
  });
});
