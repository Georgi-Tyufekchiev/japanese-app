import { createRoot } from 'react-dom/client';

import '../../src/ui/theme.css';
import '../../src/ui/tokens.css';
import '../../src/ui/base.css';
import '../../src/ui/controls.css';
import '../../src/text/text.css';
import { TextPage } from '../../src/text/TextPage';
import { applyStoredTheme } from '../../src/ui/theme';

applyStoredTheme();

// No StrictMode: a reading starts the page's hover, keys and underlines once, and ends them with the text.
createRoot(document.getElementById('root')!).render(<TextPage />);
