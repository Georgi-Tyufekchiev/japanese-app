import { useId } from 'react';

/**
 * Today's landscape: Fuji over a lake between pines, drawn once and still. Decoration only, so screen readers pass it
 * by; its colours are the theme's (today.css).
 */
export function TodayArt() {
  const id = useId();
  const sky = `${id}sky`;
  const water = `${id}water`;
  return (
    <svg className="td-art" viewBox="0 0 560 180" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" className="td-art-sky-from" />
          <stop offset="1" className="td-art-sky-to" />
        </linearGradient>
        <linearGradient id={water} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="td-art-water-from" />
          <stop offset="1" className="td-art-water-to" />
        </linearGradient>
      </defs>
      <rect width="560" height="180" fill={`url(#${sky})`} />
      <circle className="td-art-sun" cx="420" cy="66" r="44" />
      <path className="td-art-far" d="M60 132 L150 88 L196 108 L232 92 L300 132 Z" />
      <path className="td-art-fuji" d="M150 140 L292 38 Q306 30 320 38 L462 140 Z" />
      <path className="td-art-snow" d="M256 64 L292 38 Q306 30 320 38 L358 66 L340 62 L330 78 L316 60 L302 80 L290 62 L276 74 Z" />
      <path className="td-art-near" d="M0 150 L110 122 L190 140 L240 136 L300 150 Z M420 146 L492 112 L560 130 L560 150 Z" />
      <rect y="140" width="560" height="40" fill={`url(#${water})`} />
      <path className="td-art-ripple" d="M250 150 h84 M292 158 h64 M226 166 h52 M330 170 h40" />
      <path
        className="td-art-pine"
        d="M524 22 L508 62 L516 60 L500 98 L510 95 L492 134 L521 130 L521 180 L527 180 L527 130 L556 134 L538 95 L548 98 L532 60 L540 62 Z M478 86 L466 114 L473 112 L460 144 L475 141 L475 180 L481 180 L481 141 L496 144 L483 112 L490 114 Z M448 118 L439 138 L444 137 L434 160 L446 158 L446 180 L450 180 L450 158 L462 160 L452 137 L457 138 Z"
      />
      <path className="td-art-bird" d="M116 44 q7 -7 13 0 q6 -7 13 0 M146 28 q5 -5 10 0 q5 -5 10 0" />
    </svg>
  );
}
