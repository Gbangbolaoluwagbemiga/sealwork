import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';

// After a redeploy, an open tab can ask for a code chunk that no longer exists. Reload once to pick up the new build
// instead of failing in the middle of an action (guarded so it can't loop).
window.addEventListener('vite:preloadError', (e) => {
  e.preventDefault?.();
  try { if (sessionStorage.getItem('sw-reloaded') === location.href) return; sessionStorage.setItem('sw-reloaded', location.href); } catch { /* private mode */ }
  location.reload();
});
import './index.css';
createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
