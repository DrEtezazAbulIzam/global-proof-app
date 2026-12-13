/**
 * Report settings of the account: which report template, the letterhead (logo, institution names)
 * and the name printed under "Reviewer". The defaults are the University of Aleppo template.
 */
import { useEffect, useState } from 'react';
import { api, type Letterhead, type ReportPrefs, type ReportSettings, type User } from './api';
import { load, save as store } from './storage';
import { useUser } from './useUser';
import type { ReportLang } from './academicText';

export const DEFAULT_LOGO = `${import.meta.env.BASE_URL}letterhead-default.png`;
export const DEFAULT_LETTERHEAD: Letterhead = { logo: null, name: 'University of Aleppo', name2: 'جامعة حلب', unit: '' };

export interface EffectivePrefs {
  template: 'academic' | 'standard';
  letterhead: Letterhead & { logoSrc: string };
  displayName: string;
  /** true when the account uses its own letterhead */
  customLetterhead: boolean;
  /** language of the academic report */
  language: ReportLang;
  /** verification QR code on reports */
  qr: boolean;
  /** false: the administration decides the QR code */
  qrAllowUser: boolean;
}

// platform report options (set in the admin dashboard), kept on the device for offline use
let platform: ReportSettings = load<ReportSettings>('platformReport', { qr: true, allow_user: true });
const listeners = new Set<(p: ReportSettings) => void>();
let fetched = false;
export function refreshPlatformReport() {
  fetched = true;
  return api.reportSettings().then((p) => {
    store('platformReport', p); platform = p; listeners.forEach((fn) => fn(p));
  }).catch(() => { /* keep the stored value */ });
}

export function effectivePrefs(user: User | null, pf: ReportSettings = platform): EffectivePrefs {
  const p = user?.report_prefs;
  const lh = p?.letterhead ?? DEFAULT_LETTERHEAD;
  const own = pf.allow_user && typeof p?.qr === 'boolean' ? p.qr : null;
  return {
    template: p?.template === 'standard' ? 'standard' : 'academic',
    letterhead: { ...lh, logoSrc: lh.logo || DEFAULT_LOGO },
    displayName: (p?.display_name || user?.name || '').trim(),
    customLetterhead: !!p?.letterhead,
    language: p?.language === 'ar' || p?.language === 'tr' ? p.language : 'en',
    qr: own ?? pf.qr,
    qrAllowUser: pf.allow_user,
  };
}

export function useReportPrefs() {
  const user = useUser();
  const [pf, setPf] = useState<ReportSettings>(platform);
  useEffect(() => {
    listeners.add(setPf);
    if (!fetched) refreshPlatformReport();
    return () => { listeners.delete(setPf); };
  }, []);
  const prefs = effectivePrefs(user, pf);
  const save = (patch: Partial<ReportPrefs>) => {
    const cur: ReportPrefs = {
      template: prefs.template, letterhead: user?.report_prefs?.letterhead ?? null,
      display_name: user?.report_prefs?.display_name ?? '',
      language: prefs.language, qr: user?.report_prefs?.qr ?? null,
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
