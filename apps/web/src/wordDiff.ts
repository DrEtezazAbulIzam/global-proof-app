/**
 * Word-level difference between a sentence and its suggested rewording (LCS on words and punctuation marks).
 * Used to show only what changed, and to find the small objective fixes inside a medium-edit suggestion.
 */
export interface Tok { t: string; start: number; end: number }
export interface Hunk {
  /** tokens of the original that go (indexes [aFrom, aTo) into the original tokens) */
  aFrom: number; aTo: number;
  /** tokens of the suggestion that come in ([bFrom, bTo)) */
  bFrom: number; bTo: number;
}

const TOKEN = /[A-Za-z0-9]+(?:['’\-–][A-Za-z0-9]+)*|[^\sA-Za-z0-9]/g;

export function tokens(s: string): Tok[] {
  return [...s.matchAll(TOKEN)].map((m) => ({ t: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
}

const norm = (t: string) => t.replace(/[’‘]/g, "'").replace(/[–—]/g, '-');

/** The changed stretches between a and b (case counts as a change). */
export function hunks(a: Tok[], b: Tok[]): Hunk[] {
  const n = a.length, m = b.length;
  // LCS table (sentences are short: a few hundred tokens at most)
  const L: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      L[i][j] = norm(a[i].t) === norm(b[j].t) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
    }
  }
  const out: Hunk[] = [];
  let i = 0, j = 0, cur: Hunk | undefined;
  const flush = () => { if (cur) { out.push(cur); cur = undefined; } };
  while (i < n || j < m) {
    if (i < n && j < m && norm(a[i].t) === norm(b[j].t)) { flush(); i++; j++; continue; }
    cur ??= { aFrom: i, aTo: i, bFrom: j, bTo: j };
    if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) { j++; cur.bTo = j; } else { i++; cur.aTo = i; }
  }
  flush();
  return out;
}

/** Pieces of a text, each marked as kept or changed (for display). */
export function marked(text: string, toks: Tok[], changed: Set<number>): { s: string; changed: boolean }[] {
  const out: { s: string; changed: boolean }[] = [];
  let pos = 0;
  toks.forEach((tk, k) => {
    const gap = text.slice(pos, tk.start);
    const ch = changed.has(k);
    // a space between two changed tokens belongs to the change
    const prevCh = k > 0 && changed.has(k - 1);
    if (gap) push(gap, ch && prevCh);
    push(text.slice(tk.start, tk.end), ch);
    pos = tk.end;
  });
  if (pos < text.length) push(text.slice(pos), false);
  return out;
  function push(s: string, c: boolean) {
    const last = out[out.length - 1];
    if (last && last.changed === c) last.s += s; else out.push({ s, changed: c });
  }
}

/** Original and suggestion, each split into kept and changed pieces. */
export function sideBySide(a: string, b: string) {
  const ta = tokens(a), tb = tokens(b);
  const hs = hunks(ta, tb);
  const ca = new Set<number>(), cb = new Set<number>();
  for (const h of hs) {
    for (let k = h.aFrom; k < h.aTo; k++) ca.add(k);
    for (let k = h.bFrom; k < h.bTo; k++) cb.add(k);
  }
  return { before: marked(a, ta, ca), after: marked(b, tb, cb) };
}
