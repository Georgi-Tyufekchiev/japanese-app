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
  /** Text on a solid bright accent (JLPT and box colours, amber): white, or the background in dark mode. */
  onAccent: string;
  /** Text and icons on an indigo, sage or vermilion fill (same in both modes): white. */
  onSolid: string;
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
  },
};

/**
 * One colour per JLPT level (N5 first steps in green through N1 in vermilion), for rings, strips and
 * chips. Dark mode uses brighter variants so they stay readable on the dark background.
 */
const JLPT_COLORS = {
  light: { 5: '#30A46C', 4: '#12A594', 3: '#3E63DD', 2: '#8E4EC6', 1: '#E5484D' },
  dark: { 5: '#3DD68C', 4: '#0BD8B6', 3: '#7B93F5', 2: '#B78AF0', 1: '#FF6369' },
} as const;

/** One colour per writing status, from New (grey) through Starting (warm) to Mastered (green). */
const LEITNER_COLORS = {
  light: { new: '#A39A8D', 1: '#E5484D', 2: '#F06A2B', 3: '#C27C0E', 4: '#12A594', 5: '#30A46C' },
  dark: { new: '#8F877B', 1: '#FF6369', 2: '#FF8B4A', 3: '#FFB224', 4: '#0BD8B6', 5: '#3DD68C' },
} as const;

export function jlptColor(level: 1 | 2 | 3 | 4 | 5, isDark: boolean): string {
  return JLPT_COLORS[isDark ? 'dark' : 'light'][level];
}

/** Colour of a writing status; `null` is New. */
export function leitnerColor(status: 1 | 2 | 3 | 4 | 5 | null, isDark: boolean): string {
  return LEITNER_COLORS[isDark ? 'dark' : 'light'][status ?? 'new'];
}

/**
 * Colours for what Onigi Reader draws over a video or beside it (the caption line, the word popup, the transcript and
 * the 鬼 menu, the local player; docs/pc-sources.md V3). A video page is dark, so these sit with the dark palette: reader/scripts/theme-css.mjs
 * writes both as CSS variables (reader/src/ui/overlay-theme.css), so the overlay and the player do not copy hex values.
 * Names are camelCase here and kebab-case there (`captionSoft` -> `--caption-soft`).
 */
export const OVERLAY_COLORS = {
  /** Brighter accents for text on the dark ground (the JLPT dark variants): new, known, a miss. */
  indigoText: jlptColor(3, true),
  sageText: jlptColor(5, true),
  vermilionText: jlptColor(1, true),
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
  /** Plants: leaves and stems; a thirsty plant's faded leaves and stem, and the drop over it. */
  leaf: string;
  stem: string;
  wilted: string;
  wiltedStem: string;
  drop: string;
  /** A tricky kanji's bamboo stake. */
  bamboo: string;
  /** A bonsai's trunk and the season's sprig. */
  bark: string;
  /** The pots: glaze, rim, soil (dry when thirsty), feet and the kanji written on them. */
  pot: string;
  potRim: string;
  potSoil: string;
  potDry: string;
  potCrack: string;
  potFoot: string;
  potText: string;
  /** The shelf's planks and the panel behind them. */
  shelf: string;
  shelfEdge: string;
  shelfBack: string;
  shelfBorder: string;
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
}

/** The garden's ink-and-paper palette (docs/garden.md, round 4 of the mockups); dark mode is the garden at night. */
const GARDEN_COLORS: Record<'light' | 'dark', GardenColors> = {
  light: {
    leaf: '#30A46C',
    stem: '#2E7D55',
    wilted: '#C2B280',
    wiltedStem: '#A39A8D',
    drop: '#3E63DD',
    bamboo: '#B89B72',
    bark: '#22201C',
    pot: '#A4714F',
    potRim: '#B98560',
    potSoil: '#6B4A2E',
    potDry: '#C9B08A',
    potCrack: '#8A6A48',
    potFoot: '#7A5236',
    potText: '#FFFDF8',
    shelf: '#C9A97E',
    shelfEdge: '#A88A60',
    shelfBack: '#F3EDE2',
    shelfBorder: '#E8E0D3',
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
  },
  dark: {
    leaf: '#4CB782',
    stem: '#2E9D66',
    wilted: '#7D7350',
    wiltedStem: '#6F685E',
    drop: '#5B7CF0',
    bamboo: '#8A7556',
    bark: '#8A7B66',
    pot: '#57442F',
    potRim: '#6B5440',
    potSoil: '#2E241A',
    potDry: '#7A6650',
    potCrack: '#3A2E22',
    potFoot: '#3A2E22',
    potText: '#F3EEE6',
    shelf: '#3A3024',
    shelfEdge: '#2A2219',
    shelfBack: '#1A1714',
    shelfBorder: '#2A2520',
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
  },
};

export function gardenColors(isDark: boolean): GardenColors {
  return GARDEN_COLORS[isDark ? 'dark' : 'light'];
}

/**
 * Each season's sprig over the shelf and the flower stage's petals (the same in both modes): sakura, green maple,
 * red maple, and a snowy branch with plum blossoms.
 */
export const SEASON_COLORS = {
  spring: {
    sprig: ['#F4B6C2', '#E89AAB', '#F9D3DA'],
    petals: '#E89AAB',
    center: '#F4B6C2',
    /** The kanji tree: its pads' shadow, colour and highlight, and its leaves' (here blossoms') three tones. */
    pad: ['#C9788C', '#E89AAB', '#F6C9D3'],
    leaves: ['#FFF4F6', '#F9D3DA', '#F4B6C2'],
  },
  summer: {
    sprig: ['#30A46C', '#2E7D55', '#6BBF8A'],
    petals: '#7B93F5',
    center: '#3E63DD',
    pad: ['#1F6B45', '#2E9D66', '#5DB884'],
    leaves: ['#8FD3A8', '#6BBF8A', '#B5E4C5'],
  },
  autumn: {
    sprig: ['#E5484D', '#F06A2B', '#C27C0E'],
    petals: '#C27C0E',
    center: '#F06A2B',
    pad: ['#8E2A2E', '#C93A3F', '#E5603A'],
    leaves: ['#FFB224', '#F06A2B', '#FF8B6A'],
  },
  winter: {
    sprig: ['#E5484D', '#F4B6C2', '#E5484D'],
    petals: '#E5484D',
    center: '#FFB224',
    pad: ['#1C4434', '#2A5E48', '#3B7A60'],
    // Mostly snow, with some plum blossoms: a winter tree stays calm.
    leaves: ['#F3F6F8', '#FFFFFF', '#E5484D'],
  },
} as const;

/** The yard's ground around the kanji tree, per season: the soil, the mound's top and the grass tufts (or snow). */
const YARD_GROUND = {
  light: {
    spring: { soil: '#C9D6B0', top: '#B2CA92', tuft: '#7FA868' },
    summer: { soil: '#BFD3A2', top: '#A5C584', tuft: '#5E9A50' },
    autumn: { soil: '#D9C7A8', top: '#CDB894', tuft: '#A88A60' },
    winter: { soil: '#D5DEE5', top: '#F2F5F8', tuft: '#FFFFFF' },
  },
  dark: {
    spring: { soil: '#2B3A26', top: '#3E5A35', tuft: '#5E8A4E' },
    summer: { soil: '#22361F', top: '#2F5229', tuft: '#4E8A44' },
    autumn: { soil: '#3A2F20', top: '#4D3F27', tuft: '#7A6A3A' },
    winter: { soil: '#C9D3DA', top: '#EEF2F5', tuft: '#FFFFFF' },
  },
} as const;

export function yardGround(isDark: boolean, season: 'spring' | 'summer' | 'autumn' | 'winter') {
  return YARD_GROUND[isDark ? 'dark' : 'light'][season];
}

/** `#RRGGBB` with an opacity, for soft fills behind coloured text. */
export function withAlpha(hex: string, alpha: number): string {
  const byte = Math.round(Math.min(1, Math.max(0, alpha)) * 255);
  return `${hex}${byte.toString(16).padStart(2, '0')}`;
}
