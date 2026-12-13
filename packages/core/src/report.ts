/**
 * Report logic: sampling per level and the quality score.
 *
 * Sampling (the reviewer asks e.g. "5 of the 20 level-1 errors"): the
 * document is cut into as many equal parts as errors requested, and one error
 * is taken from each part, preferring the most severe, so the sample covers
 * the whole document instead of its first pages. ISO 5060:2024 discusses the
 * role of sampling in evaluation; the report always states "shown X of Y".
 *
 * Score (analytic, MQM / ISO 5060 style): penalty points per severity,
 * normalised per 1000 words. Weights and pass threshold are configurable.
 */
import type { Finding, Level, Severity } from './types.js';

export interface SampleRequest { [level: number]: number }  // level -> how many to show (0 = none)

export interface LevelSample {
  level: Level;
  total: number;
  shown: Finding[];
}

const SEV_RANK: Record<Severity, number> = { critical: 3, major: 2, minor: 1, neutral: 0 };

/** Deterministic pseudo-random generator so the same report can be reproduced. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function sampleFindings(findings: Finding[], request: SampleRequest, textLength: number,
                               seed = 1): LevelSample[] {
  const out: LevelSample[] = [];
  const rand = rng(seed);
  for (const lv of [1, 2, 3, 4] as Level[]) {
    const pool = findings.filter((f) => f.level === lv);
    const want = Math.min(request[lv] ?? 0, pool.length);
    if (!pool.length && !(lv in request)) continue;
    const shown: Finding[] = [];
    if (want > 0) {
      const used = new Set<string>();
      const seg = textLength / want;
      for (let i = 0; i < want; i++) {
        const lo = i * seg, hi = (i + 1) * seg;
        let cands = pool.filter((f) => !used.has(f.id) && f.start >= lo && f.start < hi);
        if (!cands.length) {
          // nothing in this part: take the unused finding closest to it
          const mid = (lo + hi) / 2;
          cands = pool.filter((f) => !used.has(f.id))
            .sort((a, b) => Math.abs(a.start - mid) - Math.abs(b.start - mid)).slice(0, 1);
        }
        const top = Math.max(...cands.map((f) => SEV_RANK[f.severity]));
        const best = cands.filter((f) => SEV_RANK[f.severity] === top);
        const pick = best[Math.floor(rand() * best.length)];
        used.add(pick.id);
        shown.push(pick);
      }
      shown.sort((a, b) => a.start - b.start);
    }
    out.push({ level: lv, total: pool.length, shown });
  }
  return out;
}

export interface ScoreOptions {
  weights?: Record<Severity, number>;
  /** Maximum penalty points per 1000 words to pass. */
  passThreshold?: number;
}

export interface QualityScore {
  words: number;
  counts: Record<Severity, number>;
  penaltyPoints: number;
  /** Penalty points per 1000 words. */
  normalizedPenalty: number;
  /** 100 minus the normalised penalty, floored at 0. */
  score: number;
  passThreshold: number;
  pass: boolean;
}

export const DEFAULT_WEIGHTS: Record<Severity, number> = { neutral: 0, minor: 1, major: 5, critical: 25 };

export function qualityScore(findings: Finding[], words: number, o: ScoreOptions = {}): QualityScore {
  const w = o.weights ?? DEFAULT_WEIGHTS;
  const counts: Record<Severity, number> = { critical: 0, major: 0, minor: 0, neutral: 0 };
  for (const f of findings) counts[f.severity]++;
  const penaltyPoints = (Object.keys(counts) as Severity[]).reduce((s, k) => s + counts[k] * w[k], 0);
  const normalizedPenalty = words ? (penaltyPoints * 1000) / words : 0;
  const passThreshold = o.passThreshold ?? 25;
  return {
    words, counts, penaltyPoints,
    normalizedPenalty: Math.round(normalizedPenalty * 10) / 10,
    score: Math.max(0, Math.round((100 - normalizedPenalty) * 10) / 10),
    passThreshold, pass: normalizedPenalty <= passThreshold,
  };
}
