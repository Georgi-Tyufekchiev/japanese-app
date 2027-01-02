/** Onigi Reader's mark and name, once: the drawing says nothing, the words are the name. Colours are the theme's. */
export function Brand() {
  return (
    <p className="brand">
      <svg viewBox="0 0 48 44" aria-hidden="true" focusable="false">
        <path fill="var(--on-solid)" stroke="var(--text-secondary)" strokeWidth="1.5" d="M5 22 15 7Q24-5 33 7L44 24Q52 41 35 42H13Q-5 41 5 22Z" />
        <rect x="16" y="28" width="16" height="14" rx="3" fill="var(--indigo-fill)" />
        <g fill="var(--on-amber-fill)">
          <circle cx="16" cy="19" r="2.2" />
          <circle cx="32" cy="19" r="2.2" />
        </g>
        <path fill="none" stroke="var(--on-amber-fill)" strokeWidth="2" strokeLinecap="round" d="M20.5 21q3.5 4 7 0" />
      </svg>
      Onigi Reader
    </p>
  );
}
