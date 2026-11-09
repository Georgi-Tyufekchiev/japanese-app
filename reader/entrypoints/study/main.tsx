import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../src/ui/theme.css';
import '../../src/ui/tokens.css';
import '../../src/ui/base.css';
import '../../src/study/study.css';
import '../../src/study/words/words.css';
import '../../src/daily/daily.css';
import '../../src/study/kanji/kanji.css';
import '../../src/study/lists/lists.css';
import '../../src/study/grammar/grammar.css';
import '../../src/overlay/grammar.css';
import '../../src/study/garden/garden.css';
import '../../src/study/shop/shop.css';
import { applyStoredLook } from '../../src/shop/look';
import { App } from '../../src/study/App';
import { applyStoredTheme } from '../../src/ui/theme';

applyStoredTheme();
applyStoredLook();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
