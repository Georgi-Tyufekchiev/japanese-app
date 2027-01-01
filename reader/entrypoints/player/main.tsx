import { createRoot } from 'react-dom/client';

import '../../src/ui/overlay-theme.css';
import '../../src/ui/tokens.css';
import '../../src/ui/base.css';
import '../../src/ui/controls.css';
import '../../src/player/player.css';
import { PlayerPage } from '../../src/player/PlayerPage';

// The transcript and the line follow the dark page (their CSS reads this marker, as it reads YouTube's dark mode).
document.documentElement.setAttribute('data-onigi-dark', '');
// Our own page, not a video site: the reader's neutrals (ui/overlay-theme.css).
document.documentElement.setAttribute('data-onigi-page', '');

// No StrictMode: the page starts the overlay's keys and timers once, and ends them with the page.
createRoot(document.getElementById('root')!).render(<PlayerPage />);
