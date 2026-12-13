import { useEffect, useState } from 'react';

/** Minimal hash router: #/path?query. Email links use #/verify-email?token=… and #/reset-password?token=… */
export interface Route { path: string; query: URLSearchParams }

function parse(): Route {
  const h = window.location.hash.replace(/^#/, '') || '/';
  const [path, q = ''] = h.split('?');
  return { path: path || '/', query: new URLSearchParams(q) };
}

export function useRoute(): Route {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const on = () => { setR(parse()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return r;
}

export const go = (path: string) => { window.location.hash = path; };
