import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../src/ui/theme.css';
import '../../src/ui/tokens.css';
import '../../src/ui/base.css';
import '../../src/ui/controls.css';
import '../../src/study/shell.css';
import '../../src/study/study.css';
import '../../src/study/stats.css';
import '../../src/study/settings.css';
import '../../src/study/breakdown.css';
import '../../src/study/today.css';
import '../../src/study/review/practice.css';
import '../../src/study/review/session.css';
import '../../src/study/words/words.css';
import '../../src/daily/daily.css';
import '../../src/study/kanji/kanji.css';
import '../../src/study/lists/lists.css';
import '../../src/study/palette.css';
import '../../src/study/grammar/grammar.css';
import '../../src/overlay/grammar.css';
import '../../src/study/journey/journey.css';
import { App } from '../../src/study/App';
import { applyStoredTheme } from '../../src/ui/theme';

applyStoredTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
