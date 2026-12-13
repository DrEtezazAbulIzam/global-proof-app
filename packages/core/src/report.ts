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

/**
 * How the quality score is computed. Defaults follow the Global-Proof specification:
 * MQM weights 10 / 5 / 1 / 0, penalty per 100 words, score = 100 − (points × 100 ÷ words).
 * Every value can be changed (platform default in the admin dashboard, per reviewer in the app),
 * and the values used are printed on each report.
 */
export interface Scoring {
  weights: Record<Severity, number>;
  /** Penalty is counted per this many words (100 or 1000). */
  per: number;
  /** Lowest score that passes. */
  passScore: number;
}

export const DEFAULT_WEIGHTS: Record<Severity, number> = { critical: 10, major: 5, minor: 1, neutral: 0 };
export const DEFAULT_SCORING: Scoring = { weights: DEFAULT_WEIGHTS, per: 100, passScore: 95 };

/** Fill missing or invalid values from the defaults (settings come from storage or the server). */
export function normalizeScoring(x: Partial<Scoring> | null | undefined, base: Scoring = DEFAULT_SCORING): Scoring {
  const num = (v: unknown, d: number, lo: number, hi: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : d;
  const w = (x?.weights ?? {}) as Partial<Record<Severity, number>>;
  return {
    weights: {
      critical: num(w.critical, base.weights.critical, 0, 1000), major: num(w.major, base.weights.major, 0, 1000),
      minor: num(w.minor, base.weights.minor, 0, 1000), neutral: num(w.neutral, base.weights.neutral, 0, 1000),
    },
    per: x?.per === 100 || x?.per === 1000 ? x.per : base.per,
    passScore: num(x?.passScore, base.passScore, 0, 100),
  };
}

export interface QualityScore {
  words: number;
  counts: Record<Severity, number>;
  penaltyPoints: number;
  /** Penalty points per `scoring.per` words. */
  normalizedPenalty: number;
  /** 100 minus the normalised penalty, floored at 0. */
  score: number;
  pass: boolean;
  scoring: Scoring;
}

export function qualityScore(findings: Finding[], words: number, scoring: Partial<Scoring> = {}): QualityScore {
  const sc = normalizeScoring(scoring);
  const counts: Record<Severity, number> = { critical: 0, major: 0, minor: 0, neutral: 0 };
  for (const f of findings) counts[f.severity]++;
  const penaltyPoints = (Object.keys(counts) as Severity[]).reduce((s, k) => s + counts[k] * sc.weights[k], 0);
  const normalizedPenalty = words ? (penaltyPoints * sc.per) / words : 0;
  const score = Math.max(0, Math.round((100 - normalizedPenalty) * 10) / 10);
  return {
    words, counts, penaltyPoints,
    normalizedPenalty: Math.round(normalizedPenalty * 100) / 100,
    score, pass: score >= sc.passScore, scoring: sc,
  };
}
