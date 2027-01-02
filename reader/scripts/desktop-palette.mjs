// The reader pages' own dark neutrals (docs/pc-next/README.md D1): a cool ground for Study, the text reader and the
// local video page's chrome. Only theme.css and player-theme.css get them (theme-css.mjs): never overlay-theme.css,
// which is what is drawn on a site's page. Light and KanjiApp keep constants/colors.ts as it is. Names are camelCase
// here and kebab-case in the CSS. The contrast of every pair is held by src/ui/__tests__/desktopPalette.test.ts.

/** Laid over the dark palette in theme.css. */
export const DESKTOP_DARK = {
  background: '#101217',
  surface: '#191C24',
  border: '#2B303C',
  gridLine: '#3A4050',
  text: '#F3F5FC',
  textSecondary: '#A8B1C6',
  indigoText: '#A4BAFF',
  /** The rail, a step above the canvas. */
  rail: '#151820',
  /** The current page and the chosen row. */
  selected: '#222C4A',
  /** The edge of a field, where the edge is all that says "type here" (3:1). */
  controlBorder: '#5F6880',
  /** Small text of an outline button; a page without it keeps the button's own colour (light). */
  buttonInk: '#A4BAFF',
  buttonInkSage: '#3DD68C',
  /** What a filled button is mixed with under the pointer: lighter, so its dark ink keeps its contrast. */
  buttonHoverMix: '#F3F5FC',
};

/** Laid over overlay-theme.css on the local video page, for its own chrome only. */
export const DESKTOP_PLAYER = {
  background: '#101217',
  surface: '#191C24',
  border: '#2B303C',
  text: '#F3F5FC',
  textSecondary: '#A8B1C6',
  indigoText: '#A4BAFF',
  surfaceDeep: '#151820',
  surfaceInput: '#191C24',
  surfaceRaised: '#222733',
  borderStrong: '#5F6880',
  textDim: '#C5CCDD',
};
