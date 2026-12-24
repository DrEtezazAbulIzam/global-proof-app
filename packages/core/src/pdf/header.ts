import type { DocText } from '../types.js';

interface PLine { text: string; size: number; y: number }

/** The printed lines of a page, with their letter height (the font size) and position. */
function pageLines(doc: DocText, page: number): PLine[] {
  const rows = new Map<number, { chars: string[]; sizes: number[]; y: number; x: number[] }>();
  for (let i = 0; i < doc.text.length; i++) {
    const b = doc.boxes[i];
    if (!b || b.page !== page) continue;
    const key = Math.round((b.y0 + b.y1) / 2 / 3); // one row per 3 points
    const r = rows.get(key) ?? { chars: [], sizes: [], y: (b.y0 + b.y1) / 2, x: [] };
    r.chars.push(doc.text[i]); r.sizes.push(Math.abs(b.y1 - b.y0)); r.x.push(b.x0);
    rows.set(key, r);
  }
  return [...rows.values()].sort((a, b) => a.y - b.y).map((r) => {
    const order = r.x.map((x, k) => [x, k] as const).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
    const s = [...r.sizes].sort((a, b) => a - b);
    return { text: order.map((k) => r.chars[k]).join('').replace(/\s+/g, ' ').trim(), size: s[Math.floor(s.length / 2)], y: r.y };
  }).filter((l) => l.text);
}

const latin = (s: string) => (s.match(/[A-Za-z]/g)?.length ?? 0) / Math.max(1, s.replace(/\s/g, '').length);
const NOT_TITLE = /^(abstract|keywords?|introduction|background|methods?|materials and methods|results|discussion|conclusions?|references|original (article|research)|research article|review|case report|received|accepted|doi|https?:|www\.|volume|vol\.|issue|issn|©|copyright)/i;

/**
 * The article's title and authors from its first page: the title is the largest English text near the top (one line
 * or several of the same size); the authors are the line after it with names separated by commas or "and".
 */
export function articleHeader(doc: DocText): { title: string; authors: string } {
  const lines = pageLines(doc, 1);
  if (!lines.length) return { title: '', authors: '' };
  const height = doc.pageSizes[0]?.height ?? Math.max(...lines.map((l) => l.y));
  const cand = lines.filter((l) => l.y < height * 0.6 && latin(l.text) > 0.7 && /[A-Za-z]{3,}/.test(l.text) && !NOT_TITLE.test(l.text));
  if (!cand.length) return { title: '', authors: '' };
  const big = Math.max(...cand.map((l) => l.size));
  // a title stands out from the body text; a page without one gives none (the file name is used)
  const sizes = lines.map((l) => l.size).sort((a, b) => a - b);
  if (big < sizes[Math.floor(sizes.length / 2)] * 1.15) return { title: '', authors: '' };
  const first = lines.indexOf(cand.find((l) => l.size >= big * 0.92)!);
  const title: string[] = [];
  let k = first;
  for (; k < lines.length && title.length < 4; k++) {
    const l = lines[k];
    if (l.size < big * 0.92 || latin(l.text) < 0.7) break;
    title.push(l.text);
  }
  // the authors: a smaller line right after the title, of capitalised names, with marks for affiliations (* 1 a †)
  let authors = '';
  for (let j = k; j < Math.min(lines.length, k + 3); j++) {
    const t = lines[j].text;
    if (NOT_TITLE.test(t) || latin(t) < 0.7 || /\b(department|faculty|university|hospital|college|school|institute|dept)\b/i.test(t)) break;
    const clean = t.replace(/[*†‡§¶#]+/g, '').replace(/(?<=[A-Za-z])\d+(?:,\d+)*/g, '').replace(/\s*,\s*/g, ', ').replace(/\s+/g, ' ').trim();
    const names = clean.split(/,\s*|\s+and\s+|\s*&\s*/).filter(Boolean);
    if (names.length && names.every((n) => /^[A-Z][\p{L}'’.-]*(?:\s+[\p{L}'’.-]+){0,4}$/u.test(n.trim()))) { authors = names.map((n) => n.trim()).join(', '); break; }
  }
  // a section label printed before the title ("CLINICAL REVIEW Inguinal hernias"); too short to be a title: none
  const t = title.join(' ').replace(/\s+/g, ' ').replace(/\s+([:,.;])/g, '$1').replace(/^(?:[A-Z]{2,}\s+){1,3}(?=[A-Z][a-z])/, '').trim();
  const words = t.split(/\s+/).length;
  return { title: words >= 2 && words <= 40 ? t : '', authors };
}
