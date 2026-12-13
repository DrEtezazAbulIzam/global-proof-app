/**
 * Map engine output to the Global-Proof standards:
 *   MQM error type, PES editing level, MQM / ISO 5060 severity,
 *   and a language-neutral message code for @global-proof/i18n.
 */
import type { Level, MqmType, Severity } from './types.js';

export interface Classification {
  mqm: MqmType;
  level: Level;
  severity: Severity;
  code: string;
  params: Record<string, string>;
}

/** Harper lint kinds (lint_kind()) -> classification. */
const HARPER: Record<string, Omit<Classification, 'params' | 'code'> & { code?: string }> = {
  Spelling:       { mqm: 'linguistic/spelling', level: 1, severity: 'minor' },
  Typo:           { mqm: 'linguistic/spelling', level: 1, severity: 'minor' },
  BoundaryError:  { mqm: 'linguistic/spelling', level: 1, severity: 'minor' },
  Punctuation:    { mqm: 'linguistic/punctuation', level: 1, severity: 'minor' },
  Formatting:     { mqm: 'linguistic/punctuation', level: 1, severity: 'minor' },
  Capitalization: { mqm: 'linguistic/capitalization', level: 1, severity: 'minor' },
  Repetition:     { mqm: 'linguistic/grammar', level: 1, severity: 'minor' },
  Grammar:        { mqm: 'linguistic/grammar', level: 2, severity: 'major' },
  Agreement:      { mqm: 'linguistic/agreement', level: 2, severity: 'major' },
  WordChoice:     { mqm: 'linguistic/grammar', level: 2, severity: 'minor' },
  Usage:          { mqm: 'linguistic/grammar', level: 2, severity: 'minor' },
  Eggcorn:        { mqm: 'linguistic/grammar', level: 2, severity: 'major' },
  Malapropism:    { mqm: 'linguistic/grammar', level: 2, severity: 'major' },
  Regionalism:    { mqm: 'locale/convention', level: 2, severity: 'minor' },
  Miscellaneous:  { mqm: 'linguistic/grammar', level: 2, severity: 'minor' },
  Style:          { mqm: 'style/awkward', level: 3, severity: 'neutral' },
  Readability:    { mqm: 'style/awkward', level: 3, severity: 'neutral' },
  Redundancy:     { mqm: 'style/awkward', level: 3, severity: 'neutral' },
  Enhancement:    { mqm: 'style/awkward', level: 3, severity: 'neutral' },
};

export function classifyHarper(kind: string, problem: string, suggestion: string | undefined): Classification {
  const c = HARPER[kind] ?? { mqm: 'linguistic/grammar', level: 2, severity: 'minor' };
  const code = `harper.${kind.charAt(0).toLowerCase()}${kind.slice(1)}`;
  return { ...c, code, params: { problem, suggestion: suggestion ?? '' } } as Classification;
}

const ARTICLES = new Set(['a', 'an', 'the']);
const PUNCT = /^[^\sA-Za-z0-9]+$/;

/** GECToR tag (e.g. $REPLACE_the, $TRANSFORM_VERB_VB_VBZ) -> classification. */
export function classifyGector(tag: string, problem: string, suggestion: string): Classification {
  const p = { problem, suggestion };
  if (tag === '$DELETE') {
    return PUNCT.test(problem)
      ? { mqm: 'linguistic/punctuation', level: 1, severity: 'minor', code: 'gector.deletePunct', params: p }
      : { mqm: 'linguistic/grammar', level: 2, severity: 'minor', code: 'gector.delete', params: p };
  }
  if (tag.startsWith('$APPEND_')) {
    const add = tag.slice('$APPEND_'.length);
    return PUNCT.test(add)
      ? { mqm: 'linguistic/punctuation', level: 1, severity: 'minor', code: 'gector.appendPunct', params: { ...p, add } }
      : { mqm: 'linguistic/grammar', level: 2, severity: ARTICLES.has(add.toLowerCase()) ? 'minor' : 'major',
          code: ARTICLES.has(add.toLowerCase()) ? 'gector.missingArticle' : 'gector.missingWord', params: { ...p, add } };
  }
  if (tag.startsWith('$REPLACE_')) {
    const to = tag.slice('$REPLACE_'.length);
    if (to.toLowerCase() === problem.toLowerCase())
      return { mqm: 'linguistic/capitalization', level: 1, severity: 'minor', code: 'gector.case', params: p };
    if (PUNCT.test(to) || PUNCT.test(problem))
      return { mqm: 'linguistic/punctuation', level: 1, severity: 'minor', code: 'gector.replacePunct', params: p };
    if (ARTICLES.has(to.toLowerCase()) && ARTICLES.has(problem.toLowerCase()))
      return { mqm: 'linguistic/grammar', level: 2, severity: 'minor', code: 'gector.article', params: p };
    return { mqm: 'linguistic/grammar', level: 2, severity: 'major', code: 'gector.replace', params: p };
  }
  if (tag.startsWith('$TRANSFORM_CASE'))
    return { mqm: 'linguistic/capitalization', level: 1, severity: 'minor', code: 'gector.case', params: p };
  if (tag.startsWith('$TRANSFORM_AGREEMENT'))
    return { mqm: 'linguistic/agreement', level: 2, severity: 'major', code: 'gector.number', params: p };
  if (tag.startsWith('$TRANSFORM_VERB'))
    return { mqm: 'linguistic/word-form', level: 2, severity: 'major', code: 'gector.verbForm', params: p };
  if (tag.startsWith('$MERGE') || tag.startsWith('$TRANSFORM_SPLIT'))
    return { mqm: 'linguistic/spelling', level: 1, severity: 'minor', code: 'gector.wordBoundary', params: p };
  return { mqm: 'linguistic/grammar', level: 2, severity: 'minor', code: 'gector.other', params: p };
}
