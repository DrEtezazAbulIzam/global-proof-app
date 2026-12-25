/**
 * Wording of the academic report in each report language. English is the default, as in the
 * approved University of Aleppo template; the reviewer may choose Arabic or Turkish.
 * Arabic is formal (فصحى) and uses «خطأ».
 */
import type { Severity } from '@global-proof/core';

export type ReportLang = 'en' | 'ar' | 'tr';
export type Recommendation = 'accepted' | 'minor' | 'major' | 'rejected';

export interface AcademicText {
  footer: string; page: string; of: string;
  title: string; subtitle: string; standards: string;
  unit: string; reportNo: string; date: string;
  sec: { info: string; summary: string; details: string; recommendation: string; reviewer: string };
  info: { title: string; description: string; authors: string; department: string; submission: string };
  editingLevel: string; levels: [string, string, string];
  sevLevel: string; definition: string; count: string; total: string;
  severity: Record<Severity, [string, string]>;
  sampleNote: string;
  col: { page: string; line: string; sentence: string; fix: string; reason: string; level: string; left: string; right: string };
  noRows: string;
  rec: Record<Recommendation, string>;
  name: string; signature: string; verify: string;
}

export const ACADEMIC: Record<ReportLang, AcademicText> = {
  en: {
    footer: 'Proofreading Report', page: 'Page', of: 'of',
    title: 'PROOFREADING REPORT', subtitle: 'Language review of submitted academic material',
    standards: 'Review standards: Editors Canada PES (scope) · ERRANT (error types) · MQM, adapted (severity levels)',
    unit: 'Faculty / Department', reportNo: 'Report No.', date: 'Date',
    sec: { info: 'Document Information', summary: 'Summary of Errors', details: 'Error Details', recommendation: 'Final Recommendation', reviewer: 'Reviewer' },
    info: { title: 'Article title', description: 'Description', authors: 'Author(s)', department: 'Faculty / Department', submission: 'Submission date' },
    editingLevel: 'Editing level', levels: ['Light', 'Medium', 'Heavy'],
    sevLevel: 'Error type', definition: 'Definition', count: 'No. of errors', total: 'Total',
    severity: {
      critical: ['Critical', 'Changes the meaning or misleads the reader'],
      major: ['Major', 'Hinders reading; meaning still recoverable'],
      minor: ['Minor', 'Objective error; no effect on understanding'],
      neutral: ['Neutral', 'Preference or note; not counted as an error'],
    },
    sampleNote: 'Errors listed below are a representative sample selected across the entire document.',
    col: { page: 'Page', line: 'Line', sentence: 'Sentence (error highlighted)', fix: 'Suggested correction', reason: 'Reason', level: 'Error type', left: 'left col.', right: 'right col.' },
    noRows: 'No errors selected for the report.',
    rec: { accepted: 'Accepted as submitted', minor: 'Minor revision, no re-check required', major: 'Major revision, re-check required', rejected: 'Not acceptable in its current form' },
    name: 'Name', signature: 'Signature', verify: 'Verify this report',
  },
  ar: {
    footer: 'تقرير التدقيق اللغوي', page: 'صفحة', of: 'من',
    title: 'تقرير التدقيق اللغوي', subtitle: 'مراجعة لغوية للمادة الأكاديمية المقدَّمة',
    standards: 'معايير المراجعة: Editors Canada PES (النطاق) · ERRANT (أنواع الأخطاء) · MQM بتصرّف (مستويات الشدة)',
    unit: 'الكلية / القسم', reportNo: 'رقم التقرير', date: 'التاريخ',
    sec: { info: 'معلومات الوثيقة', summary: 'ملخص الأخطاء', details: 'تفاصيل الأخطاء', recommendation: 'التوصية النهائية', reviewer: 'المدقق' },
    info: { title: 'عنوان المقال', description: 'الوصف', authors: 'المؤلف أو المؤلفون', department: 'الكلية / القسم', submission: 'تاريخ التقديم' },
    editingLevel: 'مستوى التحرير', levels: ['خفيف', 'متوسط', 'ثقيل'],
    sevLevel: 'نوع الخطأ', definition: 'التعريف', count: 'عدد الأخطاء', total: 'المجموع',
    severity: {
      critical: ['حرج', 'يغيّر المعنى أو يضلّل القارئ'],
      major: ['كبير', 'يعيق القراءة، ويبقى المعنى مفهومًا'],
      minor: ['بسيط', 'خطأ موضوعي لا يؤثر في الفهم'],
      neutral: ['محايد', 'تفضيل أو ملاحظة، ولا يُحتسب خطأً'],
    },
    sampleNote: 'الأخطاء المدرجة أدناه عيّنة تمثيلية مختارة من الوثيقة كاملةً.',
    col: { page: 'الصفحة', line: 'السطر', sentence: 'الجملة (مع تظليل الخطأ)', fix: 'التصحيح المقترح', reason: 'سبب الخطأ', level: 'نوع الخطأ', left: 'العمود الأيسر', right: 'العمود الأيمن' },
    noRows: 'لم يُختر أي خطأ لهذا التقرير.',
    rec: { accepted: 'مقبولة لغوياً', minor: 'مقبولة بعد تعديلات طفيفة دون إعادة تدقيق', major: 'تعديلات جوهرية مع إعادة التدقيق', rejected: 'غير مقبولة لغوياً بصيغتها الحالية' },
    name: 'الاسم', signature: 'التوقيع', verify: 'تحقّق من هذا التقرير',
  },
  tr: {
    footer: 'Düzelti Raporu', page: 'Sayfa', of: '/',
    title: 'DÜZELTİ RAPORU', subtitle: 'Sunulan akademik metnin dil incelemesi',
    standards: 'İnceleme standartları: Editors Canada PES (kapsam) · ERRANT (hata türleri) · MQM, uyarlanmış (önem düzeyleri)',
    unit: 'Fakülte / Bölüm', reportNo: 'Rapor No.', date: 'Tarih',
    sec: { info: 'Belge Bilgileri', summary: 'Hata Özeti', details: 'Hata Ayrıntıları', recommendation: 'Nihai Öneri', reviewer: 'İnceleyen' },
    info: { title: 'Makale başlığı', description: 'Açıklama', authors: 'Yazar(lar)', department: 'Fakülte / Bölüm', submission: 'Gönderim tarihi' },
    editingLevel: 'Düzenleme düzeyi', levels: ['Hafif', 'Orta', 'Ağır'],
    sevLevel: 'Hata türü', definition: 'Tanım', count: 'Hata sayısı', total: 'Toplam',
    severity: {
      critical: ['Kritik', 'Anlamı değiştirir veya okuru yanıltır'],
      major: ['Büyük', 'Okumayı zorlaştırır; anlam yine de anlaşılır'],
      minor: ['Küçük', 'Anlamı etkilemeyen nesnel bir hata'],
      neutral: ['Nötr', 'Tercih veya not; hata sayılmaz'],
    },
    sampleNote: 'Aşağıdaki hatalar, belgenin tamamından seçilmiş temsili bir örnektir.',
    col: { page: 'Sayfa', line: 'Satır', sentence: 'Cümle (hata vurgulanmış)', fix: 'Önerilen düzeltme', reason: 'Neden', level: 'Hata türü', left: 'sol sütun', right: 'sağ sütun' },
    noRows: 'Rapor için hata seçilmedi.',
    rec: { accepted: 'Dil açısından kabul edildi', minor: 'Küçük düzeltmelerle kabul, yeniden inceleme gerekmez', major: 'Kapsamlı düzeltme, yeniden inceleme gerekli', rejected: 'Mevcut haliyle dil açısından kabul edilemez' },
    name: 'Ad Soyad', signature: 'İmza', verify: 'Bu raporu doğrulayın',
  },
};

export const SEVERITY_ORDER: Severity[] = ['critical', 'major', 'minor', 'neutral'];
export const REC_ORDER: Recommendation[] = ['accepted', 'minor', 'major', 'rejected'];

/** The letterhead's names in the report's language: with an Arabic and a non-Arabic name, the Arabic report shows
 *  the Arabic one and the others the other one; a single name is always shown. */
export function letterheadNames(lh: { name?: string; name2?: string }, lang: ReportLang): string[] {
  const names = [lh.name, lh.name2].map((x) => (x ?? '').trim()).filter(Boolean);
  const ar = (x: string) => /[\u0600-\u06FF]/.test(x);
  const mine = names.filter((x) => ar(x) === (lang === 'ar'));
  return names.length > 1 && mine.length ? mine : names;
}
