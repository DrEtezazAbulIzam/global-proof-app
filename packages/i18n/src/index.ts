import { en, type Catalogue } from './en.js';
import { ar } from './ar.js';
import { tr } from './tr.js';

export type Lang = 'ar' | 'en' | 'tr';
export const LANGS: Record<Lang, Catalogue> = { ar, en, tr };
export type { Catalogue };

/** Fill {placeholders}; values are wrapped in the language's quotation marks when quote=true. */
export function fill(template: string, params: Record<string, string | number> = {}, lang: Lang = 'en',
                     quote = false): string {
  const [qo, qc] = LANGS[lang].meta.q;
  return template.replace(/\{(\w+)\}/g, (_, k) => {
    const v = params[k];
    if (v === undefined) return '';
    const out = quote && typeof v === 'string' && k !== 'dialect' && k !== 'note' ? `${qo}${v}${qc}` : String(v);
    // in a right-to-left sentence, English words are kept together as one left-to-right piece (isolated), or
    // «A higher» بدلاً من «The highest» comes out scrambled
    return LANGS[lang].meta.dir === 'rtl' && /[A-Za-z]/.test(String(v)) ? `\u2068${out}\u2069` : out;
  });
}

/** Translate a finding message code (from @global-proof/core) into the interface language. */
export function message(code: string, params: Record<string, string>, lang: Lang): string {
  const cat = LANGS[lang] ?? en;
  const tpl = (cat.msg as Record<string, string>)[code] ?? (en.msg as Record<string, string>)[code] ?? code;
  const p = { ...params } as Record<string, string>;
  if (p.dialect) p.dialect = (cat.dialect as Record<string, string>)[p.dialect] ?? p.dialect;
  const app = cat.app;
  if (p.problem !== undefined && p.problem.trim() === '') p.problem = app.space;
  if (p.suggestion === '') p.suggestion = app.remove;
  return fill(tpl, p, lang, true);
}

export function dir(lang: Lang): 'ltr' | 'rtl' { return LANGS[lang].meta.dir === 'rtl' ? 'rtl' : 'ltr'; }
