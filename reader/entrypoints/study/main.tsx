import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../src/ui/theme.css';
import '../../src/ui/tokens.css';
import '../../src/study/study.css';
import '../../src/study/words/words.css';
import '../../src/study/kanji/kanji.css';
import '../../src/study/lists/lists.css';
import '../../src/study/grammar/grammar.css';
import '../../src/study/garden/garden.css';
import { App } from '../../src/study/App';
import { applyStoredTheme } from '../../src/ui/theme';

applyStoredTheme();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
