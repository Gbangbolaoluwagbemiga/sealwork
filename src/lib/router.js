import { useEffect, useState } from 'react';
export function useHashRoute() {
  const get = () => (location.hash || '#/').slice(1);
  const [path, setPath] = useState(get);
  useEffect(() => { const on = () => { setPath(get()); window.scrollTo({ top: 0, behavior: 'instant' }); }; window.addEventListener('hashchange', on); return () => window.removeEventListener('hashchange', on); }, []);
  return path;
}
export const go = (p) => { location.hash = p; };
