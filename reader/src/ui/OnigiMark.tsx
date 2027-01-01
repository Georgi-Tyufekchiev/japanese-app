/** The smiling rice ball beside the name. Drawn in the theme's colours; decoration only. */
export function OnigiMark() {
  return (
    <svg viewBox="0 0 48 44" aria-hidden="true">
      <path fill="var(--onigi-rice)" stroke="var(--onigi-line)" d="M5 22 15 7Q24-5 33 7L44 24Q52 41 35 42H13Q-5 41 5 22Z" />
      <rect x="16" y="27" width="16" height="16" rx="3" fill="var(--indigo)" />
      <g fill="var(--onigi-face)">
        <circle cx="15" cy="19" r="2" />
        <circle cx="33" cy="19" r="2" />
      </g>
      <path fill="none" stroke="var(--onigi-face)" strokeWidth="2" d="M21 21q3 4 6 0" />
      <path stroke="var(--onigi-blush)" strokeWidth="3" d="M9 23h5m20 0h5" />
    </svg>
  );
}
