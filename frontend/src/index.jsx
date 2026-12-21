import React from 'react';
import ReactDOM from 'react-dom/client';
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
