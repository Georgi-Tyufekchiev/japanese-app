/**
 * Colour tokens, free of React Native so Onigi Reader on the PC uses the same meanings (docs/pc-reader.md 7.2).
 * constants/theme.ts re-exports them for the phone.
 */
export interface ThemeColors {
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
  gridLine: string;
  vermilion: string;
  indigo: string;
  sage: string;
  /** Non-blocking guidance, e.g. a stroke count that doesn't match. */
  amber: string;
  /** Soft tints of the accents, for highlighted backgrounds (chips, banners, today's progress). */
  indigoSoft: string;
  sageSoft: string;
  vermilionSoft: string;
  amberSoft: string;
  /**
   * Text shades of the meaning colours, for small text (readings, labels, a miss, the active rail item) on the
   * background, the surface and their own soft tint, 4.5:1 or more (`utils/__tests__/colorContrast.test.ts`).
   * The accents themselves stay for fills, borders and large text. Dark: the brighter JLPT variants (amber's own
   * dark value already passes).
   */
  indigoText: string;
  sageText: string;
  vermilionText: string;
  amberText: string;
  /** Dark ink for small text on the mid-tone fills (the N5 blue, Strong and Mastered), where onAccent's white is under 4.5:1. */
  onMidtone: string;
  /** Text on a solid bright accent (JLPT and box colours, amber): white, or the background in dark mode. */
  onAccent: string;
  /** Text and icons on an indigo, sage or vermilion fill (same in both modes): white. */
  onSolid: string;
  /**
   * Solid fills behind text (buttons, the flashcard ratings, selected chips), deep enough for their foreground at 4.5:1
   * or more in both themes (`utils/__tests__/colorContrast.test.ts`). Indigo, sage and vermilion carry `onSolid` white;
   * amber carries `onAmberFill` dark ink. The accents stay for borders, icons, rings and large text. Pick a pair with
   * `accentFill`.
   */
  indigoFill: string;
  sageFill: string;
  vermilionFill: string;
  amberFill: string;
  /** Dark ink on `amberFill` (amber is too bright for white in either theme). */
  onAmberFill: string;
}

/** Warm paper and sumi ink rather than cold greys; the accents stay the same. */
export const Colors: Record<'light' | 'dark', ThemeColors> = {
  light: {
    background: '#F7F3EC',
    surface: '#FFFDF8',
    text: '#22201C',
    textSecondary: '#6F685E',
    border: '#E8E0D3',
    gridLine: '#E3D9C9',
    vermilion: '#E5484D',
    indigo: '#3E63DD',
    sage: '#30A46C',
    amber: '#C27C0E',
    indigoSoft: '#E8EDFC',
    sageSoft: '#E3F4EA',
    vermilionSoft: '#FCE6E4',
    amberSoft: '#FAEFD9',
    onAccent: '#FFFFFF',
    onSolid: '#FFFFFF',
    indigoText: '#3556C8',
    sageText: '#1C7A4D',
    vermilionText: '#C22F37',
    amberText: '#8A5700',
    onMidtone: '#22201C',
    indigoFill: '#3E63DD',
    sageFill: '#1D7F50',
    vermilionFill: '#D0353A',
    amberFill: '#C27C0E',
    onAmberFill: '#14120F',
  },
  dark: {
    background: '#14120F',
    surface: '#1F1C18',
    text: '#F3EEE6',
    textSecondary: '#A39A8D',
    border: '#332E28',
    gridLine: '#433C34',
    vermilion: '#E5484D',
    indigo: '#5B7CF0',
    sage: '#30A46C',
    amber: '#FFB224',
    indigoSoft: '#1F2645',
    sageSoft: '#173326',
    vermilionSoft: '#3B1D1C',
    amberSoft: '#3A2C12',
    onAccent: '#14120F',
    onSolid: '#FFFFFF',
    indigoText: '#7B93F5',
    sageText: '#3DD68C',
    vermilionText: '#FF6369',
    amberText: '#FFB224',
    onMidtone: '#14120F',
    // The light indigo, as OVERLAY_COLORS.indigoFill: the dark accent #5B7CF0 is too pale for white.
    indigoFill: '#3E63DD',
    sageFill: '#1D7F50',
    vermilionFill: '#D0353A',
    amberFill: '#FFB224',
    onAmberFill: '#14120F',
  },
};

/**
 * One colour per JLPT level, a cool ramp from N5 blue through indigo, violet and plum to N1 pink, for rings, strips
 * and chips. No green, teal, orange or gold (those are the writing boxes, so a level never looks like a box) and no red
 * (vermilion is a miss). Dark mode uses brighter variants so they stay readable on the dark background.
 */
const JLPT_COLORS = {
  light: { 5: '#0090FF', 4: '#3E63DD', 3: '#8E4EC6', 2: '#AB4ABA', 1: '#C7368F' },
  dark: { 5: '#70B8FF', 4: '#7B93F5', 3: '#B78AF0', 2: '#E796F3', 1: '#FF8DCC' },
} as const;

/**
 * One colour per writing status, from New (grey) through a warm ramp with no red (vermilion is a miss, never a stage):
 * Starting orange, Familiar amber, Confident olive gold, Strong teal, Mastered green.
 */
const LEITNER_COLORS = {
  light: { new: '#A39A8D', 1: '#F0782B', 2: '#C27C0E', 3: '#9C8F0A', 4: '#12A594', 5: '#30A46C' },
  dark: { new: '#8F877B', 1: '#FF8B4A', 2: '#FFB224', 3: '#D4C030', 4: '#0BD8B6', 5: '#3DD68C' },
} as const;

/**
 * Small-text shades of the JLPT and writing-status colours: 4.5:1 or more on the background, the surface and the
 * colour's own 16% tint (`withAlpha(color, 0.16)` over the surface, as chips draw it). Light mode needs darker shades;
 * dark mode keeps the bright colours, except New's grey, lifted a little.
 */
const JLPT_TEXT_COLORS = {
  light: { 5: '#0A63B5', 4: '#3158DB', 3: '#8742C2', 2: '#953EA3', 1: '#A92B74' },
  dark: JLPT_COLORS.dark,
} as const;

const LEITNER_TEXT_COLORS = {
  light: { new: '#70675A', 1: '#AE4B0C', 2: '#8E5B0A', 3: '#716707', 4: '#0C7267', 5: '#22754D' },
  dark: { ...LEITNER_COLORS.dark, new: '#9D968C' },
} as const;

export function jlptColor(level: 1 | 2 | 3 | 4 | 5, isDark: boolean): string {
  return JLPT_COLORS[isDark ? 'dark' : 'light'][level];
}

/** Colour of a writing status; `null` is New. */
export function leitnerColor(status: 1 | 2 | 3 | 4 | 5 | null, isDark: boolean): string {
  return LEITNER_COLORS[isDark ? 'dark' : 'light'][status ?? 'new'];
}

/** `jlptColor` for small text (labels, chips); the plain colour stays for rings, strips, fills and large text. */
export function jlptTextColor(level: 1 | 2 | 3 | 4 | 5, isDark: boolean): string {
  return JLPT_TEXT_COLORS[isDark ? 'dark' : 'light'][level];
}

/** `leitnerColor` for small text (a status name, a chip); `null` is New. */
export function leitnerTextColor(status: 1 | 2 | 3 | 4 | 5 | null, isDark: boolean): string {
  return LEITNER_TEXT_COLORS[isDark ? 'dark' : 'light'][status ?? 'new'];
}

export type FillAccent = 'indigo' | 'sage' | 'vermilion' | 'amber';

/** A solid fill and the foreground that goes on it (4.5:1 or more), for one of the four accents. */
export function accentFill(colors: ThemeColors, accent: FillAccent): { fill: string; foreground: string } {
  switch (accent) {
    case 'indigo':
      return { fill: colors.indigoFill, foreground: colors.onSolid };
    case 'sage':
      return { fill: colors.sageFill, foreground: colors.onSolid };
    case 'vermilion':
      return { fill: colors.vermilionFill, foreground: colors.onSolid };
    case 'amber':
      return { fill: colors.amberFill, foreground: colors.onAmberFill };
  }
}

/**
 * Colours for what Onigi Reader draws over a video or beside it (the caption line, the word popup, the transcript and
 * the 鬼 menu, the local player; docs/pc-sources.md V3). A video page is dark, so these sit with the dark palette: reader/scripts/theme-css.mjs
 * writes both as CSS variables (reader/src/ui/overlay-theme.css), so the overlay and the player do not copy hex values.
 * Names are camelCase here and kebab-case there (`captionSoft` -> `--caption-soft`).
 */
export const OVERLAY_COLORS = {
  /** Brighter accents for text on the dark ground (the JLPT dark variants): new, known, a miss. */
  indigoText: Colors.dark.indigoText,
  sageText: Colors.dark.sageText,
  vermilionText: Colors.dark.vermilionText,
  /** Solid indigo behind white (the light indigo, as on a light page's buttons). */
  indigoFill: Colors.light.indigo,
  /** The caption line's text and its soft and faint forms, and paper white for the mine button. */
  caption: Colors.light.surface,
  captionSoft: 'rgba(255, 253, 248, 0.82)',
  captionFaint: 'rgba(255, 253, 248, 0.55)',
  captionPaper: Colors.light.background,
  /** White icons on the player's control bar. */
  controlIcon: '#FFFFFF',
  /** The video's own black. */
  videoBlack: '#000000',
  /** Lines and text between the palette's secondary text and its border. */
  borderStrong: '#5C554B',
  divider: '#3A342D',
  textSoft: '#D8D0C4',
  textDim: '#CFC6B8',
  textLyrics: '#C8BFB1',
  /** Raised dark surfaces: a hovered row, a field, a button, the deepest bar. */
  surfaceHover: '#2A2621',
  surfaceRaised: '#2F2A24',
  surfaceInput: '#24201B',
  surfaceDeep: '#1A1713',
  /** Light panel (YouTube's light page): its hovered row. */
  surfaceHoverLight: '#F3EEE6',
  /** Scrims and veils over the picture. */
  scrim: 'rgba(20, 18, 15, 0.78)',
  veilHover: 'rgba(247, 243, 236, 0.16)',
  veilActive: 'rgba(247, 243, 236, 0.18)',
  veilFaint: 'rgba(247, 243, 236, 0.08)',
  popupSurface: 'rgba(31, 28, 24, 0.96)',
  menuSurface: 'rgba(28, 25, 21, 0.96)',
  chipSurface: 'rgba(31, 28, 24, 0.95)',
  drawerSurface: 'rgba(31, 28, 24, 0.94)',
  /** The lyrics panel over a music video: border, hover and current line, and the shade it fades in from. */
  lyricsBorder: 'rgba(255, 255, 255, 0.16)',
  lyricsHover: 'rgba(255, 255, 255, 0.1)',
  lyricsCurrent: 'rgba(123, 147, 245, 0.25)',
  shade: 'rgba(10, 9, 8, 0.86)',
  shadeClear: 'rgba(10, 9, 8, 0)',
  /** The indigo wash behind a dragged-over drop target; the glow behind the 鬼 mark. */
  indigoWash: 'rgba(62, 99, 221, 0.08)',
  vermilionGlow: 'rgba(229, 72, 77, 0.9)',
} as const;

export interface GardenColors {
  /** A leaf (the gifts' greenery). */
  leaf: string;
  /** Tama's bamboo basket. */
  basket: string;
  basketInside: string;
  basketWeave: string;
  basketRim: string;
  basketText: string;
  /** Tama: a white calico with an ink outline, visible on both backgrounds. */
  catFur: string;
  catInk: string;
  catPatch: string;
  catDark: string;
  blush: string;
  whisker: string;
  /** Paper: the note, the postcard, the lantern; the indigo noren cloth. */
  paper: string;
  paperLine: string;
  lanternPaper: string;
  lanternCap: string;
  lanternGlow: string;
  cloth: string;
  clothDots: string;
  /** Gifts: the daruma's red, gold, the wind chime's glass, the stone lantern. */
  red: string;
  gold: string;
  glass: string;
  glassEdge: string;
  stone: string;
  stoneLine: string;
  /** Woven and carved things: straw (the sugegasa, the tanuki's hat, the marquetry box), its lines, the lantern's and fan's ribs, wood. */
  straw: string;
  strawDeep: string;
  strawLine: string;
  rib: string;
  wood: string;
  /** The yunomi's glaze and its band. */
  glaze: string;
  glazeBand: string;
  /** The Shigaraki tanuki: fur, belly, eyes and their shine, the sake flask. */
  tanukiFur: string;
  tanukiBelly: string;
  tanukiEye: string;
  eyeShine: string;
  flask: string;
  /** Yuki the Shiba: coat, white markings, the shaded haunches, the inner ear. */
  shiba: string;
  shibaWhite: string;
  shibaShade: string;
  shibaEar: string;
}

/** The journey's ink-and-paper palette for Tama, Yuki and the souvenirs (docs/journey.md); dark mode is night. */
const GARDEN_COLORS: Record<'light' | 'dark', GardenColors> = {
  light: {
    leaf: '#30A46C',
    basket: '#B08A5E',
    basketInside: '#7A5A3A',
    basketWeave: '#8A6A48',
    basketRim: '#C9A97E',
    basketText: '#FFFDF8',
    catFur: '#FFFDF8',
    catInk: '#22201C',
    catPatch: '#F06A2B',
    catDark: '#22201C',
    blush: '#F4B6C2',
    whisker: '#A39A8D',
    paper: '#FFFDF8',
    paperLine: '#A39A8D',
    lanternPaper: '#F3E3B5',
    lanternCap: '#22201C',
    lanternGlow: '#FFB224',
    cloth: '#2B3F7A',
    clothDots: '#FFFDF8',
    red: '#E5484D',
    gold: '#C27C0E',
    glass: '#BFD3EE',
    glassEdge: '#9DB4D6',
    stone: '#B8AE9F',
    stoneLine: '#6F685E',
    straw: '#C9A97E',
    strawDeep: '#D9B36A',
    strawLine: '#A88A60',
    rib: '#C9B48A',
    wood: '#8A6A48',
    glaze: '#7E9C7A',
    glazeBand: '#5E7D5A',
    tanukiFur: '#7A5A3A',
    tanukiBelly: '#E8D9BE',
    tanukiEye: '#3A2C1E',
    eyeShine: '#F3EEE6',
    flask: '#F3E3B5',
    shiba: '#D9873E',
    shibaWhite: '#FFF4E8',
    shibaShade: '#B86A2C',
    shibaEar: '#B5652A',
  },
  dark: {
    leaf: '#4CB782',
    basket: '#8A6A48',
    basketInside: '#3A2C1E',
    basketWeave: '#6B4F33',
    basketRim: '#A4825C',
    basketText: '#F3EEE6',
    catFur: '#F3EEE6',
    catInk: '#14120F',
    catPatch: '#FF8B4A',
    catDark: '#2A2622',
    blush: '#F4B6C2',
    whisker: '#A39A8D',
    paper: '#F3EEE6',
    paperLine: '#6F685E',
    lanternPaper: '#F3E3B5',
    lanternCap: '#2A2622',
    lanternGlow: '#FFB224',
    cloth: '#2B3F7A',
    clothDots: '#F3EEE6',
    red: '#E5484D',
    gold: '#FFB224',
    glass: '#BFD3EE',
    glassEdge: '#9DB4D6',
    stone: '#6B6358',
    stoneLine: '#A39A8D',
    straw: '#C9A97E',
    strawDeep: '#D9B36A',
    strawLine: '#A88A60',
    rib: '#C9B48A',
    wood: '#8A6A48',
    glaze: '#7E9C7A',
    glazeBand: '#5E7D5A',
    tanukiFur: '#7A5A3A',
    tanukiBelly: '#E8D9BE',
    tanukiEye: '#3A2C1E',
    eyeShine: '#F3EEE6',
    flask: '#F3E3B5',
    shiba: '#D9873E',
    shibaWhite: '#FFF4E8',
    shibaShade: '#B86A2C',
    shibaEar: '#B5652A',
  },
};

export function gardenColors(isDark: boolean): GardenColors {
  return GARDEN_COLORS[isDark ? 'dark' : 'light'];
}

/** `#RRGGBB` with an opacity, for soft fills behind coloured text. */
export function withAlpha(hex: string, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${hex}${byte.toString(16).padStart(2, '0')}`;
}
