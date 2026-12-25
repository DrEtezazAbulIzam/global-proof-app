/**
 * The paper's structure from GROBID (on our server): only the prose paragraphs are proofread. Author names,
 * affiliations, addresses, references, captions, formulas and notes are left alone, found by GROBID's models
 * rather than by rules written for each case. Offline (or if GROBID is unavailable) the device's own filters apply.
 */
import type { Finding } from '@global-proof/core';
import { callBytes } from './api';

export interface Box { page: number; x: number; y: number; w: number; h: number }
export interface Zones { prose: Box[]; skip: Box[] }

/** Ask the server for the structure of the PDF (null when offline or unavailable). */
export async function fetchZones(bytes: Uint8Array): Promise<Zones | null> {
  const r = await callBytes('/zones', { method: 'POST', body: bytes as BodyInit, headers: { 'Content-Type': 'application/pdf' } });
  const z = await r.json() as Zones;
  return z.prose?.length ? z : null;
}

const inside = (b: Box, page: number, x: number, y: number) => b.page === page && x >= b.x - 2 && x <= b.x + b.w + 2 && y >= b.y - 2 && y <= b.y + b.h + 2;

/** Is the finding in the paper's prose (and not on a name, a citation or a reference inside it)? */
export function inProse(f: Finding, z: Zones): boolean {
  const rects = f.location?.rects ?? [];
  if (!rects.length) return true;
  return rects.every((r) => {
    const x = (r.x0 + r.x1) / 2, y = (r.y0 + r.y1) / 2;
    return z.prose.some((b) => inside(b, r.page, x, y)) && !z.skip.some((b) => inside(b, r.page, x, y));
  });
}

/**
 * Keep the findings in the prose. A safety net: if the boxes do not line up with this PDF's pages (most findings
 * would fall outside), the structure is not used at all.
 */
// rules that look at what is outside the prose on purpose: section numbers in headings, the full stop beside a
// citation (GROBID marks both as "not prose", which was dropping them)
const LAYOUT = (f: Finding) => f.code === 'rule.headingDot' || f.code.startsWith('rule.citation.');

export function proseOnly(findings: Finding[], z: Zones | null | undefined): Finding[] {
  if (!z || !findings.length) return findings;
  const kept = findings.filter((f) => LAYOUT(f) || inProse(f, z));
  return kept.length < findings.length * 0.25 ? findings : kept;
}
