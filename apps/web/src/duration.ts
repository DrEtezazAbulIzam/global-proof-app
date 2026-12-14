import type { useI18n } from './i18n';
type I = ReturnType<typeof useI18n>;
/** 26 → "26 s", 80 → "1 min 20 s" (in the interface language). */
export function duration(i: Pick<I, 'c' | 'f'>, seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return '—';
  const n = Math.round(seconds);
  return n < 60 ? i.f(i.c.app.secs, { n }) : i.f(i.c.app.minSecs, { m: Math.floor(n / 60), s: n % 60 });
}
