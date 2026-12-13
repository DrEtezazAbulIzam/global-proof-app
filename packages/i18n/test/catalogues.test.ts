import { describe, expect, it } from 'vitest';
import { LANGS } from '../src/index.js';

type Tree = { [k: string]: unknown };
function flat(o: unknown, p = '', out: Record<string, string> = {}) {
  if (typeof o === 'string') out[p] = o;
  else if (Array.isArray(o)) o.forEach((v, i) => flat(v, `${p}[${i}]`, out));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o as Tree)) flat(v, p ? `${p}.${k}` : k, out);
  return out;
}
const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
const en = flat(LANGS.en);

describe('catalogues', () => {
  for (const lang of ['ar', 'tr'] as const) {
    const cat = flat(LANGS[lang]);
    it(`${lang}: same keys as English`, () => {
      expect(Object.keys(cat).sort()).toEqual(Object.keys(en).sort());
    });
    it(`${lang}: same {placeholders} as English`, () => {
      const bad = Object.keys(en).filter((k) => cat[k] !== undefined && vars(cat[k]) !== vars(en[k]));
      expect(bad).toEqual([]);
    });
    it(`${lang}: nothing left empty`, () => {
      expect(Object.keys(cat).filter((k) => !cat[k].trim())).toEqual([]);
    });
  }
  it('Arabic: formal and neutral wording, «خطأ» not «غلط»', () => {
    const ar = Object.values(flat(LANGS.ar)).join('\n');
    expect(ar).not.toMatch(/غلط|هيك|شو |بدك|منيح|هلق|عم /);
    expect(ar).not.toMatch(/(^|\s)(اختر|أدخل|انقر|اضغط|يمكنك|عليك|لديك|حسابك|ملفك|تقريرك)(\s|$)/);
  });
});
