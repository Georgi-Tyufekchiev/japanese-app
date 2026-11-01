import type { Season } from '@/utils/garden';

/**
 * The PC garden's own muted ink-wash palette (docs/pc-garden.md 10), from docs/pc-garden-art/scene.dc.html.
 * Drawn in day colours; the time-of-day veil (step 7) darkens it. Exposed to the drawings as `--g-*` variables.
 */
const BASE = {
  ink: '#2A2622', soft: '#7A7266', far: '#B3AE9F', fuji: '#9EA3B0', roof: '#4C4F57', roofLine: '#33363D',
  wood: '#7E6246', deck: '#B89A74', deckLine: '#8E7254', shoji: '#F2EADB', room: '#3A3229', cloth: '#33477F',
  ground: '#E6DECB', earth: '#C9B48E', earthLine: '#A8926C', dry: '#DCCAA8', water: '#AFC6D5', waterEdge: '#86A3B8',
  stone: '#B3ACA0', stoneTop: '#CEC8BC', trunk: '#5E4B3B', bamboo: '#A8935E', straw: '#C9AE72', road: '#D8CAAA',
  red: '#C2493F', gold: '#D9A441', copper: '#B07848', fur: '#F4EFE6', patch: '#E39256', patchDark: '#4A423A',
  basket: '#8E6E4C', basketIn: '#4E3C2A', basketWeave: '#6E5338', basketRim: '#A8875F', cushion: '#B65A48',
  label: '#EAD9B6', labelEdge: '#8E7254', labelText: '#2A2622', sky1: '#E3DAC6', sky2: '#F6F1E7', mist: '#EFE3C4',
  drop: '#3E63DD', nose: '#E89AAB', blush: '#EDB3B8', tea: '#7C9466', card: '#FBF6EA', zz: '#7A7266',
  shiba: '#D9A15F', shibaDark: '#B7793A', cream: '#F4EBD8', tanuki: '#8A6C4C',
};

const SEASONS: Record<Season, Record<string, string>> = {
  spring: { leaf: '#86A872', leafLight: '#AFC898', stem: '#678A57', flower: '#F2CBD3', center: '#D98C9E', bud: '#E3A2B1', grass: '#8FAA78', hill: '#B9C79E', pad0: '#B98390', pad1: '#E9BAC4', pad2: '#F6DCE2', lv0: '#FBEFF2', lv1: '#F2CBD3', lv2: '#D98C9E' },
  summer: { leaf: '#4F8E5E', leafLight: '#7DB38C', stem: '#3D7550', flower: '#93A6E0', center: '#4A63B8', bud: '#A8B9DA', grass: '#6A9A5B', hill: '#9DB686', pad0: '#3E6A4A', pad1: '#5F8F65', pad2: '#86B08A', lv0: '#A7CFAE', lv1: '#7DB38C', lv2: '#3E6A4A' },
  autumn: { leaf: '#9C9148', leafLight: '#BFA75A', stem: '#7D6E3A', flower: '#E7B04A', center: '#B97C1E', bud: '#DDA04A', grass: '#ABA06A', hill: '#C6B887', pad0: '#8E3C30', pad1: '#C0583F', pad2: '#DB8350', lv0: '#E9B45A', lv1: '#D7783F', lv2: '#A8422F' },
  winter: { leaf: '#577A66', leafLight: '#78977F', stem: '#46604F', flower: '#C9524A', center: '#D9A441', bud: '#B04840', grass: '#BFC6C1', hill: '#E6E6E1', pad0: '#33503F', pad1: '#4B6B57', pad2: '#668672', lv0: '#F4F6F7', lv1: '#FFFFFF', lv2: '#C9524A', ground: '#EFEEEA', earth: '#D6CCB8', dry: '#E3DACA' },
};

/** CSS custom properties for the drawings: `fill: var(--g-leaf)`. */
export function paletteVars(season: Season): Record<string, string> {
  const merged = { ...BASE, ...SEASONS[season] };
  return Object.fromEntries(Object.entries(merged).map(([name, value]) => [`--g-${name}`, value]));
}

/** `style` for a drawing that fills with a palette colour. */
export const fill = (name: string) => ({ fill: `var(--g-${name})` });
/** Ink outline at a weight (1.2 main shapes, 0.8–1 details, docs/pc-garden.md 10). */
export const ink = (width = 1.2) => ({ stroke: 'var(--g-ink)', strokeWidth: width });
export const stroke = (name: string, width: number) => ({ stroke: `var(--g-${name})`, strokeWidth: width, fill: 'none' });
