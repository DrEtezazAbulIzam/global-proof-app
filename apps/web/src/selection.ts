import { categoryOf, CATEGORIES, type Category } from '@global-proof/core';
/**
 * Which findings go into the report, per level.
 *  - auto:   "N of the M errors of this level", spread over the whole file (core sampleFindings)
 *  - manual: exactly the findings the reviewer ticked
 * Findings marked "not an error" (status 'rejected') never count.
 */
import { sampleFindings, type Finding, type Level, type LevelSample } from '@global-proof/core';
import type { Session } from './App';

export interface LevelSelection { mode: 'auto' | 'manual'; count: number; picked: string[] }
export type Selection = Partial<Record<Level, LevelSelection>>;

export const DEFAULT_COUNT = 5;

/** The kind of an error, for grouping and leaving whole kinds out of the report (e.g. spacing). */
/** Error type of the specification (spelling, agreement, … spacing, consistency; style / structure for levels 3-4). */
export function kindOf(f: Finding): string {
  return categoryOf(f);
}

export function isExcluded(session: Session, f: Finding): boolean {
  return (session.excluded?.[f.level] ?? []).includes(kindOf(f));
}

/** Kinds present in a level with their counts (errors marked "not an error" left out). */
export function kindsOf(session: Session, level: Level): { kind: string; n: number }[] {
  const m = new Map<string, number>();
  session.findings.filter((f) => f.level === level && session.status[f.id] !== 'rejected')
    .forEach((f) => m.set(kindOf(f), (m.get(kindOf(f)) ?? 0) + 1));
  return [...m.entries()].map(([kind, n]) => ({ kind, n })).sort((a, b) => CATEGORIES.indexOf(a.kind as Category) - CATEGORIES.indexOf(b.kind as Category));
}

export function toggleKind(session: Session, level: Level, kind: string): Session['excluded'] {
  const cur = session.excluded?.[level] ?? [];
  return { ...session.excluded, [level]: cur.includes(kind) ? cur.filter((k) => k !== kind) : [...cur, kind] };
}

/** Findings of a level that can go into the report, with the reviewer's edits applied, in reading order. */
export function pool(session: Session, level: Level): Finding[] {
  return session.findings
    .filter((f) => f.level === level && session.status[f.id] !== 'rejected' && !isExcluded(session, f))
    .map((f) => (session.edits[f.id] !== undefined ? { ...f, suggestions: [session.edits[f.id]] } : f))
    .sort((a, b) => a.start - b.start);
}

export function levelSel(session: Session, level: Level): LevelSelection {
  return session.selection[level] ?? { mode: 'auto', count: DEFAULT_COUNT, picked: [] };
}

/** The findings of this level that will appear in the report. */
export function chosen(session: Session, level: Level): Finding[] {
  const p = pool(session, level);
  const sel = levelSel(session, level);
  if (sel.mode === 'manual') {
    const set = new Set(sel.picked);
    return p.filter((f) => set.has(f.id));
  }
  // notes the reviewer adds by hand (a layout or usage note, params.optIn) are never picked automatically
  const auto = p.filter((f) => !f.params?.optIn);
  const want = Math.min(sel.count, auto.length);
  return sampleFindings(auto, { [level]: want }, session.doc.text.length, 1)[0]?.shown ?? [];
}

export function chosenIds(session: Session, level: Level): Set<string> {
  return new Set(chosen(session, level).map((f) => f.id));
}

/** Levels that were checked, for the report and the results list. */
export function checkedLevels(session: Session): Level[] {
  const depth = depthOf(session.options);
  return ([1, 2, 3] as Level[]).filter((l) => l <= depth || session.findings.some((f) => f.level === l));
}

/**
 * The three depths shown (light, medium, heavy): every objective error (the engines' levels 1 and 2) is light,
 * the model's notes on unclear sentences are medium, style rewrites and structure notes are heavy.
 */
export function shownLevel<T extends { level: Level; code?: string }>(f: T): T {
  // the model's work at the medium level stays with the medium level, errors it found inside sentences included:
  // the light level gives the same result whatever depth is chosen
  const tier = /^llm\.(clarity|fix|grammar)/.test(f.code ?? '') ? 2 : f.level >= 3 ? 3 : 1;
  return f.level === tier ? f : { ...f, level: tier as Level };
}
/** the depth chosen for a check (older checks: from their levels) */
export const depthOf = (o: { depth?: 1 | 2 | 3; levels: Level[] }): 1 | 2 | 3 => o.depth ?? (o.levels.some((l) => l > 2) ? 3 : 1);

export function reportSamples(session: Session): LevelSample[] {
  return checkedLevels(session).map((level) => ({ level, total: pool(session, level).length, shown: chosen(session, level) }));
}

/** Tick/untick one finding: switches the level to manual, starting from what was already chosen. */
export function toggleFinding(session: Session, level: Level, id: string): Selection {
  const sel = levelSel(session, level);
  const current = sel.mode === 'manual' ? new Set(sel.picked) : chosenIds(session, level);
  if (current.has(id)) current.delete(id); else current.add(id);
  return { ...session.selection, [level]: { mode: 'manual', count: sel.count, picked: [...current] } };
}

export function setAuto(session: Session, level: Level, count: number): Selection {
  const max = pool(session, level).length;
  return { ...session.selection, [level]: { mode: 'auto', count: Math.max(0, Math.min(count, max)), picked: [] } };
}

export function selectAll(session: Session, level: Level, all: boolean): Selection {
  const sel = levelSel(session, level);
  return { ...session.selection, [level]: { mode: 'manual', count: sel.count, picked: all ? pool(session, level).map((f) => f.id) : [] } };
}
