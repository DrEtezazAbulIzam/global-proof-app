/**
 * Report settings of the account: which report template, the letterhead (logo, institution names)
 * and the name printed under "Reviewer". The defaults are the University of Aleppo template.
 */
import { api, type Letterhead, type ReportPrefs, type User } from './api';
import { useUser } from './useUser';

export const DEFAULT_LOGO = `${import.meta.env.BASE_URL}letterhead-default.png`;
export const DEFAULT_LETTERHEAD: Letterhead = { logo: null, name: 'University of Aleppo', name2: 'جامعة حلب', unit: '' };

export interface EffectivePrefs {
  template: 'academic' | 'standard';
  letterhead: Letterhead & { logoSrc: string };
  displayName: string;
  /** true when the account uses its own letterhead */
  customLetterhead: boolean;
}

export function effectivePrefs(user: User | null): EffectivePrefs {
  const p = user?.report_prefs;
  const lh = p?.letterhead ?? DEFAULT_LETTERHEAD;
  return {
    template: p?.template === 'standard' ? 'standard' : 'academic',
    letterhead: { ...lh, logoSrc: lh.logo || DEFAULT_LOGO },
    displayName: (p?.display_name || user?.name || '').trim(),
    customLetterhead: !!p?.letterhead,
  };
}

export function useReportPrefs() {
  const user = useUser();
  const prefs = effectivePrefs(user);
  const save = (patch: Partial<ReportPrefs>) => {
    const cur: ReportPrefs = {
      template: prefs.template, letterhead: user?.report_prefs?.letterhead ?? null,
      display_name: user?.report_prefs?.display_name ?? '',
    };
    return api.updateMe({ report_prefs: { ...cur, ...patch } });
  };
  return { prefs, save };
}

/** A logo picked by the user, made small enough to store in the account (PNG, at most 400 px). */
export function shrinkImage(file: File, max = 400): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / img.width, max / img.height);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
