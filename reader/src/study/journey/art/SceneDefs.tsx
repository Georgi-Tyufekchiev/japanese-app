import { stroke } from '../palette';
import { SkyGlowDefs } from './Life';

/**
 * The filters and patterns the journey's drawings share: the hand-drawn wobble, a soft blur, the lattice and the
 * tie-dye dots of the noren, and the lantern glow. Render once in each <svg> that draws a gift or the map.
 */
export function SceneDefs() {
  return (
    <defs>
      <filter id="g-wobble" x="-2%" y="-2%" width="104%" height="104%">
        <feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="2" seed="7" result="n" />
        <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <SkyGlowDefs />
      <filter id="g-soft" x="-10%" y="-30%" width="120%" height="160%">
        <feGaussianBlur stdDeviation="2.4" />
      </filter>
      <pattern id="g-lattice" width="15" height="22" patternUnits="userSpaceOnUse">
        <path d="M15,0 L15,22 M0,22 L15,22" style={stroke('deckLine', 1)} />
      </pattern>
      <pattern id="g-shibori" width="9" height="9" patternUnits="userSpaceOnUse">
        <circle cx="4.5" cy="4.5" r="1.4" style={{ fill: '#F4EFE6', opacity: 0.85 }} />
      </pattern>
    </defs>
  );
}
