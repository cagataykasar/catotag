/* eslint-disable no-restricted-globals */

// Precaching service worker built by CRA 5's Workbox InjectManifest plugin.
// Caches the app shell so the app can reopen offline; never caches API traffic.

import { clientsClaim } from 'workbox-core';
import { ExpirationPlugin } from 'workbox-expiration';
import { precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute } from 'workbox-routing';
import { StaleWhileRevalidate } from 'workbox-strategies';

clientsClaim();

// Precache webpack-emitted assets (HTML, JS, CSS) plus the public icons and manifest.
const publicUrl = process.env.PUBLIC_URL || '';
const shellAssets = [
  `${publicUrl}/site.webmanifest?v=2`,
  `${publicUrl}/favicon.ico?v=2`,
  `${publicUrl}/favicon-16x16.png?v=2`,
  `${publicUrl}/favicon-32x32.png?v=2`,
  `${publicUrl}/apple-touch-icon.png?v=2`,
  `${publicUrl}/android-chrome-192x192.png?v=2`,
  `${publicUrl}/android-chrome-512x512.png?v=2`,
  `${publicUrl}/maskable-512x512.png?v=2`,
].map((url) => ({ url, revision: null }));

precacheAndRoute([...self.__WB_MANIFEST, ...shellAssets]);

// API paths are never served from the app-shell fallback or cached by the worker.
const apiPathRegexp = /^\/(api|users|sync)(\/|$)/;
const fileExtensionRegexp = new RegExp('/[^/?]+\\.[^/]+$');

// App-shell navigation routing: same-origin navigations fall back to index.html.
registerRoute(
  ({ request, url }) => {
    if (request.mode !== 'navigate') {
      return false;
    }
    if (url.origin !== self.location.origin) {
      return false;
    }
    if (url.pathname.startsWith('/_') || apiPathRegexp.test(url.pathname)) {
      return false;
    }
    if (url.pathname.match(fileExtensionRegexp)) {
      return false;
    }
    return true;
  },
  createHandlerBoundToURL(`${publicUrl}/index.html`)
);

// Runtime cache for same-origin icons and manifest (e.g. unversioned /favicon.ico requests).
registerRoute(
  ({ request, url }) =>
    request.method === 'GET' &&
    url.origin === self.location.origin &&
    !apiPathRegexp.test(url.pathname) &&
    /\.(png|ico|webmanifest)$/.test(url.pathname),
  new StaleWhileRevalidate({
    cacheName: 'static-assets',
    plugins: [new ExpirationPlugin({ maxEntries: 32 })],
  })
);

// Activate a waiting worker only when the user explicitly chooses to reload.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
