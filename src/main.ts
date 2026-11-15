import './app.css';
import { mount } from 'svelte';
import App from './App.svelte';
import { app } from './lib/state.svelte';
import { installGuards, installViewport } from './lib/touch';

installGuards();
installViewport();

mount(App, { target: document.getElementById('app')! });
(window as any).__ready = true;

addEventListener('online', () => { app.online = true; app.maybeRefresh(); });
addEventListener('offline', () => { app.online = false; });
document.addEventListener('visibilitychange', () => { if (!document.hidden) app.maybeRefresh(); });
setTimeout(() => app.maybeRefresh(), 300);

// Service worker: quiet updates. A new version takes over on the next open (or when the page is hidden).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  const hadController = !!navigator.serviceWorker.controller;
  let pending = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (document.hidden) location.reload(); else pending = true;
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden && pending) location.reload(); });
  navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).then((reg) => {
    // iOS does not check sw.js on every launch of a home-screen app.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
  }).catch(() => {});
}
