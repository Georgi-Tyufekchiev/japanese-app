/**
 * The chapter drawings' own palette (components/lesson/motifs.tsx). Picture colours, not UI roles: they stay the
 * same in both themes, like the art in a schoolbook. Each hue has a light tint for the rim round its shapes.
 */
export const motifColors = {
  coral: '#ed7459',
  coralLight: '#ec896f',
  pink: '#f4a99a',
  pinkLight: '#ffd3c4',
  cream: '#ffe4c2',
  creamLight: '#ffe6cb',
  ivory: '#fff3d4',
  white: '#ffffff',
  teal: '#438a7e',
  tealLight: '#73b9b7',
  blue: '#638ab1',
  blueLight: '#a9c2dc',
  slate: '#8895ba',
  yuzu: '#f3b348',
  yuzuLight: '#ffda86',
  yuzuBright: '#ffba55',
  wood: '#a9705c',
  woodLight: '#e0ab8c',
  outline: '#343852',
} as const;
