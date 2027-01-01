/** The control bar's icons, drawn in the button's colour. */
const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

const SPEAKER = 'M4 9h4l5-4v14l-5-4H4z';

export const SoundIcon = () => <Icon path={`${SPEAKER}M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12`} />;

export const MutedIcon = () => <Icon path={`${SPEAKER}M16.5 9.5l5 5M21.5 9.5l-5 5`} />;

export const FullscreenIcon = ({ leave }: { leave: boolean }) => (
  <Icon path={leave ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'} />
);
