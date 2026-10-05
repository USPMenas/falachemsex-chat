import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Nunito auto-hospedada (subconjunto latino): nenhuma requisição a serviços de fontes de terceiros.
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import './styles/tokens.css';
import './styles/globals.css';
import { App } from './app/App';
import { AppProviders } from './app/providers/AppProviders';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
);
