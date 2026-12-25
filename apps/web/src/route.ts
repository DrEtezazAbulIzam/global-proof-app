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

/** `replace`: in place of the current history entry (a passing step such as #/open, so Back does not return to it). */
export const go = (path: string, replace = false) => {
  if (replace) window.location.replace(`#${path}`);
  else window.location.hash = path;
};
