import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/700.css';
import './styles/theme.css';
import { App } from './App';
import { initSongs } from './lib/songs';
import { startSync } from './lib/sync';

void initSongs().finally(() => {
  createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);
  startSync();
});
// Installerbar app (PWA): fungerar offline efter första besöket. Bara i den byggda versionen.
if ('serviceWorker' in navigator && import.meta.env.PROD) addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => {}));
