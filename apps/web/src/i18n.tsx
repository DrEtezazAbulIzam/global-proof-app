import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { LANGS, fill, message, dir, type Lang, type Catalogue } from '@global-proof/i18n';
import { load, save } from './storage';

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  c: Catalogue;
  dir: 'ltr' | 'rtl';
  /** fill a template with {params} */
  f: (template: string, params?: Record<string, string | number>) => string;
  /** translate a finding message code */
  msg: (code: string, params: Record<string, string>) => string;
}

const Ctx = createContext<I18n | null>(null);

function initialLang(): Lang {
  const saved = load<Lang | null>('lang', null);
  if (saved && saved in LANGS) return saved;
  const nav = (navigator.language || 'en').slice(0, 2);
  return nav === 'ar' ? 'ar' : nav === 'tr' ? 'tr' : 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  const setLang = (l: Lang) => { setLangState(l); save('lang', l); };
  const value = useMemo<I18n>(() => ({
    lang, setLang, c: LANGS[lang], dir: dir(lang),
    f: (t, p) => fill(t, p ?? {}, lang),
    msg: (code, params) => message(code, params, lang),
  }), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir(lang);
  }, [lang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n() {
  const v = useContext(Ctx);
  if (!v) throw new Error('I18nProvider missing');
  return v;
}
