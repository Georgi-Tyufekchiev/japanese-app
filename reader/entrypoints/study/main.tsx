import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '../../src/ui/theme.css';
import '../../src/ui/tokens.css';
import '../../src/study/study.css';
import { App } from '../../src/study/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
