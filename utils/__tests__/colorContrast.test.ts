import { accentFill, Colors, jlptColor, jlptTextColor, leitnerColor, leitnerTextColor, withAlpha, type FillAccent, type ThemeColors } from '../../constants/colors';

/** WCAG 2.x relative luminance and contrast ratio of two #RRGGBB colours. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** `#RRGGBBAA` (as `withAlpha` writes it) drawn over an opaque `#RRGGBB`, as the screen shows it. */
function composite(over: string, under: string): string {
  const alpha = over.length === 9 ? parseInt(over.slice(7, 9), 16) / 255 : 1;
  const channel = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) => Math.round(channel(over, i) * alpha + channel(under, i) * (1 - alpha)).toString(16).padStart(2, '0'))
    .join('')}`;
}

const MIN = 4.5;
const MODES = ['light', 'dark'] as const;

// docs/pc-redesign.md 6, T5: meaning colours were under 4.5:1 as small text. Each text shade is held against the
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
    // White on Strong's teal (3.07), Mastered sage (3.16) and the N5 blue (3.26), light theme.
    for (const fill of [leitnerColor(4, false), jlptColor(5, false), leitnerColor(5, false)]) {
      expect(contrast(Colors.light.onAccent, fill)).toBeLessThan(MIN);
      expect(contrast(Colors.light.onMidtone, fill)).toBeGreaterThanOrEqual(MIN);
    }
    for (const fill of [leitnerColor(4, true), jlptColor(5, true), leitnerColor(5, true)]) {
      expect(contrast(Colors.dark.onMidtone, fill)).toBeGreaterThanOrEqual(MIN);
    }
  });

  it('keeps the accents as they were', () => {
    expect(Colors.light.indigo).toBe('#3E63DD');
    expect(Colors.light.sage).toBe('#30A46C');
    expect(Colors.light.vermilion).toBe('#E5484D');
    expect(Colors.light.amber).toBe('#C27C0E');
    expect(Colors.dark.indigo).toBe('#5B7CF0');
    expect(Colors.dark.amber).toBe('#FFB224');
  });
});

const ACCENTS: FillAccent[] = ['indigo', 'sage', 'vermilion', 'amber'];
const LEVELS = [1, 2, 3, 4, 5] as const;
const STATUSES = [null, 1, 2, 3, 4, 5] as const;

describe('solid fills and their foreground', () => {
  for (const mode of MODES) {
    for (const accent of ACCENTS) {
      it(`${mode}: text on the ${accent} fill is at least ${MIN}:1`, () => {
        const { fill, foreground } = accentFill(Colors[mode], accent);
        expect(contrast(foreground, fill)).toBeGreaterThanOrEqual(MIN);
      });
    }
  }

  it('white on the raw accents failed before and passes on the fills', () => {
    const { light, dark } = Colors;
    expect(contrast(light.onSolid, light.sage)).toBeLessThan(MIN); // 3.16
    expect(contrast(light.onSolid, light.vermilion)).toBeLessThan(MIN); // 3.91
    expect(contrast(dark.onSolid, dark.indigo)).toBeLessThan(MIN); // 3.76
    expect(contrast(light.onSolid, light.amber)).toBeLessThan(MIN); // 3.40
    expect(contrast(dark.onSolid, dark.amber)).toBeLessThan(MIN); // the Hard rating, 1.80
    expect(contrast(light.onSolid, light.sageFill)).toBeGreaterThanOrEqual(MIN);
    expect(contrast(light.onSolid, light.vermilionFill)).toBeGreaterThanOrEqual(MIN);
    expect(contrast(dark.onSolid, dark.indigoFill)).toBeGreaterThanOrEqual(MIN);
    expect(contrast(light.onAmberFill, light.amberFill)).toBeGreaterThanOrEqual(MIN);
    expect(contrast(dark.onAmberFill, dark.amberFill)).toBeGreaterThanOrEqual(MIN);
  });
});

describe('small-text shades of the JLPT and writing-status colours', () => {
  for (const mode of MODES) {
    const isDark = mode === 'dark';
    const c = Colors[mode];
    const cases: [string, string, string][] = [
      ...LEVELS.map((level): [string, string, string] => [`N${level}`, jlptTextColor(level, isDark), jlptColor(level, isDark)]),
      ...STATUSES.map((status): [string, string, string] => [
        `status ${status ?? 'new'}`,
        leitnerTextColor(status, isDark),
        leitnerColor(status, isDark),
      ]),
    ];
    for (const [name, text, color] of cases) {
      it(`${mode}: ${name} on the background, the surface and its 16% tint is at least ${MIN}:1`, () => {
        expect(contrast(text, c.background)).toBeGreaterThanOrEqual(MIN);
        expect(contrast(text, c.surface)).toBeGreaterThanOrEqual(MIN);
        expect(contrast(text, composite(withAlpha(color, 0.16), c.surface))).toBeGreaterThanOrEqual(MIN);
      });
    }
  }

  it('light: each raw colour failed as small text somewhere (the background, the surface or its tint)', () => {
    const c = Colors.light;
    const worst = (color: string) =>
      Math.min(contrast(color, c.background), contrast(color, c.surface), contrast(color, composite(withAlpha(color, 0.16), c.surface)));
    for (const level of LEVELS) expect(worst(jlptColor(level, false))).toBeLessThan(MIN);
    for (const status of STATUSES) expect(worst(leitnerColor(status, false))).toBeLessThan(MIN);
  });
});

describe('the writing-status ramp', () => {
  it('has no red: Starting is no longer vermilion', () => {
    for (const isDark of [false, true]) {
      const c = Colors[isDark ? 'dark' : 'light'];
      for (const status of STATUSES) {
        expect(leitnerColor(status, isDark)).not.toBe(c.vermilion);
        expect(leitnerColor(status, isDark)).not.toBe(c.vermilionText);
      }
    }
  });

  it('keeps every status distinct', () => {
    for (const isDark of [false, true]) {
      const all = STATUSES.map((status) => leitnerColor(status, isDark));
      expect(new Set(all).size).toBe(all.length);
    }
  });
});

describe('the JLPT ramp', () => {
  it('has no red and never shares a colour with a writing box', () => {
    for (const isDark of [false, true]) {
      const c = Colors[isDark ? 'dark' : 'light'];
      const boxes = new Set(STATUSES.flatMap((status) => [leitnerColor(status, isDark), leitnerTextColor(status, isDark)]));
      for (const level of LEVELS) {
        for (const color of [jlptColor(level, isDark), jlptTextColor(level, isDark)]) {
          expect([c.vermilion, c.vermilionText, c.sage, c.sageText, c.amber]).not.toContain(color);
          expect(boxes.has(color)).toBe(false);
        }
      }
    }
  });

  it('keeps every level distinct', () => {
    for (const isDark of [false, true]) {
      const all = LEVELS.map((level) => jlptColor(level, isDark));
      expect(new Set(all).size).toBe(all.length);
    }
  });
});
