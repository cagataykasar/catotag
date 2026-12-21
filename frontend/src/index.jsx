import React from 'react';
import ReactDOM from 'react-dom/client';
// Fonts (self-hosted, latin + latin-ext for Turkish): Barlow Condensed for display, IBM Plex Sans for UI
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-ext-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-ext-700.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-ext-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-ext-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-ext-600.css';
import './index.css';
import App from './App';
import { applyStoredTheme } from './lib/theme';
import { notifySwReady, notifySwUpdate } from './components/SwBanner';
import * as serviceWorkerRegistration from './serviceWorkerRegistration';

applyStoredTheme();

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

if (process.env.NODE_ENV === 'production') {
  serviceWorkerRegistration.register({
    onUpdate: notifySwUpdate,
    onSuccess: notifySwReady,
  });
}
