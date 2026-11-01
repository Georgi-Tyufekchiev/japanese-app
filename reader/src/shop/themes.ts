/**
 * Study's bought themes, cursors and papers (docs/pc-shop.md 4.4): token sets for the surfaces only. A theme never
 * touches the colours that carry meaning (vermilion, indigo, sage, amber, their soft tints, `--word-*`), which stay
 * KanjiApp's; themes.test.ts checks every set for AA text and for the meaning colours on its surfaces.
 */

export interface SurfaceTokens {
  background: string;
  surface: string;
  text: string;
  textSecondary: string;
  border: string;
  gridLine: string;
}

export interface ThemeSet {
  id: string;
  light: SurfaceTokens;
  dark: SurfaceTokens;
}

export const THEME_SETS: readonly ThemeSet[] = [
  {
    id: 'theme-sumi',
    light: { background: '#EEEDEA', surface: '#FAFAF7', text: '#1E1E1C', textSecondary: '#5C5B57', border: '#D8D7D2', gridLine: '#CFCEC8' },
    dark: { background: '#111111', surface: '#1B1B1B', text: '#ECECE9', textSecondary: '#A09F9A', border: '#2E2E2E', gridLine: '#3D3D3D' },
  },
  {
    id: 'theme-sakura',
    light: { background: '#FAEFEE', surface: '#FFFAF9', text: '#2A1E21', textSecondary: '#715860', border: '#EBD3D3', gridLine: '#E4C8C9' },
    dark: { background: '#1B1216', surface: '#26191E', text: '#F5E9EA', textSecondary: '#B79EA4', border: '#3C2A31', gridLine: '#4C363E' },
  },
  {
    id: 'theme-ai',
    light: { background: '#ECEFF7', surface: '#F8F9FD', text: '#1B2133', textSecondary: '#525C76', border: '#D3D9EA', gridLine: '#C8D0E4' },
    dark: { background: '#0D1324', surface: '#141B30', text: '#E8ECF7', textSecondary: '#9CA7C4', border: '#25304D', gridLine: '#33405F' },
  },
  {
    id: 'theme-koke',
    light: { background: '#EBEEE4', surface: '#F8FAF3', text: '#1F251C', textSecondary: '#566050', border: '#D6DBCA', gridLine: '#CCD2BE' },
    dark: { background: '#11150F', surface: '#1A1F17', text: '#E9EDE2', textSecondary: '#A1A995', border: '#2D3328', gridLine: '#3C4336' },
  },
  {
    id: 'theme-hinoki',
    light: { background: '#F2E7D3', surface: '#FBF5E8', text: '#2B2217', textSecondary: '#66573F', border: '#E0D0B4', gridLine: '#D6C4A4' },
    dark: { background: '#1C1610', surface: '#271F17', text: '#F2E8D8', textSecondary: '#B5A589', border: '#3D3327', gridLine: '#4D4032' },
  },
];

export function themeSet(id: string | undefined): ThemeSet | undefined {
  return THEME_SETS.find((set) => set.id === id);
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const declarations = (tokens: SurfaceTokens) =>
  Object.entries(tokens)
    .map(([name, value]) => `--${kebab(name)}: ${value};`)
    .join(' ');

/**
 * The CSS for one theme, in the structure of the generated theme.css: the light set always, the dark set when the
 * system is dark (unless the learner pinned light) or the learner pinned dark. Later and more specific than theme.css.
 */
export function themeCss(set: ThemeSet): string {
  const root = `:root[data-shop-theme='${set.id}']`;
  return [
    `${root} { ${declarations(set.light)} }`,
    `@media (prefers-color-scheme: dark) { ${root}:not([data-theme='light']) { ${declarations(set.dark)} } }`,
    `${root}[data-theme='dark'] { ${declarations(set.dark)} }`,
  ].join('\n');
}

export type PaperId = 'paper-hanshi' | 'paper-mino' | 'paper-kinpaku';
export type CursorId = 'cursor-fude' | 'cursor-paw';

/**
 * A paper is a texture under the strokes only, faint enough that a stroke never hides in it. SVG data URIs, so no
 * files: fibres for 美濃和紙, flecks for 金箔, a faint ruled grain for 半紙. Alpha is low and the same in both modes
 * (it is drawn over the canvas's own fill).
 */
export const PAPER_TEXTURES: Record<PaperId, string> = {
  'paper-hanshi':
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cg stroke='%238a7a60' stroke-opacity='0.07' stroke-width='1'%3E%3Cpath d='M0 30h120M0 75h120M0 105h120'/%3E%3C/g%3E%3C/svg%3E\")",
  'paper-mino':
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cg fill='none' stroke='%238a7a60' stroke-opacity='0.12' stroke-width='0.8' stroke-linecap='round'%3E%3Cpath d='M12 20q18 6 30 2M90 12q14 10 34 6M30 70q22-8 44-2M110 84q16 4 38-2M20 130q16 8 40 2M96 140q18-4 44 4M60 44q10 12 26 14M136 52q8 12 18 18'/%3E%3C/g%3E%3C/svg%3E\")",
  'paper-kinpaku':
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cg fill='%23d9a441' fill-opacity='0.2'%3E%3Cpath d='M14 22l5-2 2 5-5 2zM96 14l4 1-1 4-4-1zM128 66l5 1-2 5-4-2zM40 96l4-2 3 4-5 2zM84 124l5 0-1 5-5-1zM20 140l3-1 2 3-3 2zM140 120l4 1-2 4-3-2zM60 50l3 0 0 3-3 0z'/%3E%3C/g%3E%3C/svg%3E\")",
};

/**
 * Cursors for Study, SVG data URIs with a hotspot (docs/pc-shop.md 4.4). Set on `body`, so only what has no cursor of
 * its own takes them: text fields keep the I-beam, buttons the hand, and the pen canvas its crosshair, where the pen
 * draws. A pale halo keeps them seen on dark surfaces.
 */
export const CURSORS: Record<CursorId, string> = {
  'cursor-fude':
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Cg stroke-linecap='round' fill='none'%3E%3Cpath d='M28 4L12 20' stroke='%23FFFDF8' stroke-width='6'/%3E%3Cpath d='M28 4L12 20' stroke='%232A2622' stroke-width='3'/%3E%3C/g%3E%3Cpath d='M12 20C8 22 6 26 3 29C8 29 13 27 15 23Z' fill='%232A2622' stroke='%23FFFDF8' stroke-width='1.5' stroke-linejoin='round'/%3E%3C/svg%3E\") 3 29, auto",
  'cursor-paw':
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='32' height='32'%3E%3Cg fill='%232A2622' stroke='%23FFFDF8' stroke-width='1.5'%3E%3Cellipse cx='16' cy='21' rx='7' ry='6'/%3E%3Cellipse cx='7' cy='13' rx='2.8' ry='3.6'/%3E%3Cellipse cx='13' cy='8' rx='2.8' ry='3.8'/%3E%3Cellipse cx='19.5' cy='8' rx='2.8' ry='3.8'/%3E%3Cellipse cx='25.5' cy='13' rx='2.8' ry='3.6'/%3E%3C/g%3E%3C/svg%3E\") 16 16, auto",
};
