import { useId } from 'react';

/*
 * Today's night lake (morning in the light theme): Fuji, pines and the moon, from docs/pc-next/reference.html. Still
 * and decorative; every colour is a class in today.css, mixed from the theme's.
 */
const PINE = 'M0 0-5 18-3 17-11 30-7 29-19 47-9 44-23 62-5 59-4 82H4L5 59 23 62 9 44 19 47 7 29 11 30 3 17 5 18Z';
const PINES = [
  'translate(1373 12) scale(2.4)',
  'translate(1322 67) scale(1.7)',
  'translate(1280 112)',
  'translate(1240 122)',
  'translate(1213 151) scale(.6)',
  'translate(1170 161) scale(.6)',
];

export function Scene({ className }: { className?: string }) {
  // Ids unique per scene, without the characters url(#…) dislikes.
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  return (
    <svg className={className} viewBox="540 0 860 230" preserveAspectRatio="xMaxYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`sky${id}`} x2="0" y2="1">
          <stop className="scene-sky-top" />
          <stop offset=".58" className="scene-sky-mid" />
          <stop offset="1" className="scene-sky-low" />
        </linearGradient>
        <path id={`pine${id}`} d={PINE} />
      </defs>
      <path fill={`url(#sky${id})`} d="M530 0H1400V230H530Z" />
      <circle className="scene-moon" cx="1170" cy="76" r="42" />
      <path
        className="scene-cloud"
        d="M812 77q16-10 56-8l9-4q18 0 20 4l51 4zM1205 79l54-5 9-5 35 6 72 4zM1110 105l50-6 14 2 38-1 35 5z"
      />
      <path className="scene-range" d="M530 220 790 115l90 41 211-36 70 26 70-12 169-53v149H530Z" />
      <path className="scene-fuji" d="M650 195 850 125 920 90 970 53 990 48 1010 51 1080 102 1170 142 1330 198V230H650Z" />
      <path className="scene-shade" d="M973 54 994 48 1010 51 1080 102 1170 142 1074 115 1069 123 1037 99 1045 116 1009 87 1010 97 997 81 977 105 991 70Z" />
      <path className="scene-snow" d="M923 88 970 53 990 48 1010 51 1052 82 1013 67 1023 82 1003 69 996 78 992 63 976 76 978 69 951 87 956 74Z" />
      <path className="scene-hills" d="M600 121 684 132 710 118 759 130 828 151 948 170 1145 172 1231 127 1298 132 1375 86 1400 89V230H600Z" />
      <path className="scene-lake" d="M760 163H1240L1160 230H665Z" />
      <path className="scene-ripple" d="M901 178h76m-43 11h112m-265 7h94m207-25h42m-55 19h58m-155 19h74m-145 10h164" />
      <path className="scene-shore" d="M550 120 750 156 939 198 752 203 980 230H550ZM980 230l213-65 145-32 62-10v107Z" />
      <g className="scene-pines">
        <path d="M1040 230l176-38 105-37 79-43v118Z" />
        {PINES.map((transform) => (
          <use key={transform} href={`#pine${id}`} transform={transform} />
        ))}
        <path d="M813 47q11-3 19 5 2-9 20-10-12 3-19 16-6-9-20-11M865 30q6-1 11 3 4-6 13-6-9 3-13 10-5-5-11-7" />
      </g>
    </svg>
  );
}
