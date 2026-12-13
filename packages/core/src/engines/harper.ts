/**
 * Harper (Apache-2.0) - fast rule-based checker, used for level 1 and part of level 2.
 * The caller creates the linter (LocalLinter in Node/tests, WorkerLinter in the app)
 * so that the core stays environment-independent.
 */
import { classifyHarper } from '../classify.js';
import type { Finding } from '../types.js';

export interface HarperLintLike {
  span(): { start: number; end: number };
  lint_kind(): string;
  message(): string;
  get_problem_text(): string;
  suggestions(): { get_replacement_text(): string }[];
}
export interface HarperLinterLike {
  lint(text: string, options?: { language?: string }): Promise<HarperLintLike[]>;
  importWords?(words: string[]): Promise<void>;
}

export async function runHarper(linter: HarperLinterLike, text: string): Promise<Omit<Finding, 'id'>[]> {
  const lints = await linter.lint(text);
  return lints.map((l) => {
    const { start, end } = l.span();
    const suggestions = l.suggestions().map((s) => s.get_replacement_text()).slice(0, 3);
    const problem = text.slice(start, end);
    const c = classifyHarper(l.lint_kind(), problem, suggestions[0]);
    return {
      start, end, problem, suggestions,
      code: c.code, params: c.params, engineMessage: l.message(),
      source: 'harper' as const, mqm: c.mqm, level: c.level, severity: c.severity,
    };
  });
}
