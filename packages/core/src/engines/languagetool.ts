/**
 * LanguageTool (run on our server): its rule matches made into findings. Only matches with a correction are
 * kept: a rule that only "notes" something is not a clear error.
 */
import type { Finding, MqmType, Level } from '../types.js';

type Raw = Omit<Finding, 'id'>;

export interface LtMatch {
  offset: number; length: number; replacements: string[];
  rule: string; category: string; issue: string; message: string;
}

const SKIP_CATEGORIES = new Set(['TYPOGRAPHY', 'STYLE', 'REDUNDANCY', 'PLAIN_ENGLISH', 'WIKIPEDIA', 'REPETITIONS_STYLE', 'MISC_STYLE']);
// rules that are taste, or that the device already does better (the English variety is the consistency rules' job)
const SKIP_RULES = /^(EN_QUOTES|DASH_RULE|WHITESPACE_RULE|COMMA_PARENTHESIS_WHITESPACE|UPPERCASE_SENTENCE_START|EN_UNPAIRED|PUNCTUATION_PARAGRAPH_END|ENGLISH_WORD_REPEAT_BEGINNING_RULE|SENTENCE_WHITESPACE|DOUBLE_PUNCTUATION|ARROWS|MULTIPLICATION_SIGN|EN_GB_SIMPLE_REPLACE|EN_US_SIMPLE_REPLACE|OXFORD_SPELLING|MORFOLOGIK_RULE_EN_GB.*|MORFOLOGIK_RULE_EN_AU|MORFOLOGIK_RULE_EN_CA|TOO_LONG_SENTENCE|THREE_NN|COMMA_COMPOUND_SENTENCE.*|SENT_START_CONJUNCTIVE_LINKING_ADVERB_COMMA|PROFANITY)$/;

function kind(m: LtMatch): { code: string; mqm: MqmType; level: Level } {
  if (m.rule === 'ENGLISH_WORD_REPEAT_RULE') return { code: 'harper.repetition', mqm: 'linguistic/grammar', level: 1 };
  if (m.category === 'TYPOS' || /^(MORFOLOGIK|HUNSPELL)/.test(m.rule)) return { code: 'lt.spelling', mqm: 'linguistic/spelling', level: 1 };
  if (m.category === 'CASING') return { code: 'lt.casing', mqm: 'linguistic/capitalization', level: 1 };
  if (m.category === 'PUNCTUATION') return { code: 'lt.punctuation', mqm: 'linguistic/punctuation', level: 1 };
  return { code: 'lt.grammar', mqm: 'linguistic/grammar', level: 2 };
}

export function fromLanguageTool(text: string, matches: LtMatch[]): Raw[] {
  const out: Raw[] = [];
  for (const m of matches) {
    if (SKIP_CATEGORIES.has(m.category) || SKIP_RULES.test(m.rule)) continue;
    const sug = m.replacements[0];
    if (sug === undefined) continue;
    const start = m.offset, end = m.offset + m.length;
    const problem = text.slice(start, end);
    if (!problem.trim() && !sug.trim()) continue;
    if (sug === problem) continue;
    const k = kind(m);
    // spelling stays with the device (its dictionaries know medical words and names)
    if (k.code === 'lt.spelling') continue;
    out.push({
      start, end, problem, suggestions: [sug], code: k.code, mqm: k.mqm, level: k.level,
      severity: k.level === 1 ? 'minor' : 'major', source: 'languagetool',
      params: { problem, suggestion: sug, rule: m.rule },
    });
  }
  return out;
}
