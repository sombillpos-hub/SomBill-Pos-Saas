import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/globals.css';
import './styles/ember.css';
import { SITE_CONFIG } from './services/siteConfig';

// Adaptive 1G/2G/3G/4G/5G+ & Offline network class on <html>
(() => {
  const conn = (navigator as unknown as { connection?: { effectiveType?: string; saveData?: boolean; addEventListener?: (t: string, fn: () => void) => void } }).connection;
  const apply = () => {
    const tier = navigator.onLine === false ? 'offline' : conn?.saveData || conn?.effectiveType === 'slow-2g' || conn?.effectiveType === '2g' ? 'slow' : 'normal';
    document.documentElement.setAttribute('data-sb-net', tier);
  };
  apply();
  conn?.addEventListener?.('change', apply);
  window.addEventListener('online', apply);
  window.addEventListener('offline', apply);
})();

// Sign-in lives in the dashboards app: /login (and its common aliases) on the website forwards there.
const SIGN_IN_PATHS = new Set(['/login', '/signin', '/sign-in', '/log-in', '/dashboard', '/app']);
const currentPath = window.location.pathname.replace(/\/+$/, '').toLowerCase() || '/';
if (SIGN_IN_PATHS.has(currentPath)) window.location.replace(SITE_CONFIG.signInUrl);
else createRoot(document.getElementById('root')!).render(<App />);
