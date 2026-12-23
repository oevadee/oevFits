import { ThemeProvider } from 'oev-design-system/web';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import 'oev-design-system/web.css';
import './styles.css';
import { theme } from './theme';

theme.apply();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider store={theme}>
      <App />
    </ThemeProvider>
  </StrictMode>,
);
