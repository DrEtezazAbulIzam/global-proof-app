/**
 * Wording of the academic report in each report language. English is the default, as in the
 * approved University of Aleppo template; the reviewer may choose Arabic or Turkish.
 * Arabic is formal (فصحى) and uses «خطأ».
 */
import type { Severity } from '@global-proof/core';

export type ReportLang = 'en' | 'ar' | 'tr';
export type Recommendation = 'accepted' | 'minor' | 'major';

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
    footer: 'English Proofreading Report', page: 'Page', of: 'of',
    title: 'ENGLISH PROOFREADING REPORT', subtitle: 'Language review of submitted academic material',
    standards: 'Review standards: Editors Canada PES (scope) · ERRANT (error types) · MQM, adapted (severity levels)',
    unit: 'Faculty / Department', reportNo: 'Report No.', date: 'Date',
    sec: { info: 'Document Information', summary: 'Summary of Errors', details: 'Error Details', recommendation: 'Final Recommendation', reviewer: 'Reviewer' },
    info: { title: 'Article title', description: 'Description', authors: 'Author(s)', department: 'Faculty / Department', submission: 'Submission date' },
    editingLevel: 'Editing level', levels: ['Light', 'Medium', 'Heavy'],
    sevLevel: 'Severity level', definition: 'Definition (adapted from MQM)', count: 'No. of errors', total: 'Total',
    severity: {
      critical: ['Critical', 'Changes the meaning or misleads the reader'],
      major: ['Major', 'Hinders reading; meaning still recoverable'],
      minor: ['Minor', 'Objective error; no effect on understanding'],
      neutral: ['Neutral', 'Preference or note; not counted as an error'],
    },
    sampleNote: 'Errors listed below are a representative sample selected across the entire document.',
    col: { page: 'Page', line: 'Line', sentence: 'Sentence (error highlighted)', fix: 'Suggested correction', reason: 'Reason', level: 'Level', left: 'left col.', right: 'right col.' },
    noRows: 'No errors selected for the report.',
    rec: { accepted: 'Accepted as submitted', minor: 'Minor language revision required', major: 'Major language revision required' },
    name: 'Name', signature: 'Signature', verify: 'Verify this report',
  },
  ar: {
    footer: 'تقرير التدقيق اللغوي للنصوص الإنجليزية', page: 'صفحة', of: 'من',
    title: 'تقرير التدقيق اللغوي للنصوص الإنجليزية', subtitle: 'مراجعة لغوية للمادة الأكاديمية المقدَّمة',
    standards: 'معايير المراجعة: Editors Canada PES (النطاق) · ERRANT (أنواع الأخطاء) · MQM بتصرّف (مستويات الشدة)',
    unit: 'الكلية / القسم', reportNo: 'رقم التقرير', date: 'التاريخ',
    sec: { info: 'معلومات الوثيقة', summary: 'ملخص الأخطاء', details: 'تفاصيل الأخطاء', recommendation: 'التوصية النهائية', reviewer: 'المراجع' },
    info: { title: 'عنوان المقال', description: 'الوصف', authors: 'المؤلف أو المؤلفون', department: 'الكلية / القسم', submission: 'تاريخ التقديم' },
    editingLevel: 'مستوى التحرير', levels: ['خفيف (Light)', 'متوسط (Medium)', 'ثقيل (Heavy)'],
    sevLevel: 'مستوى الشدة', definition: 'التعريف (مقتبس من MQM بتصرّف)', count: 'عدد الأخطاء', total: 'المجموع',
    severity: {
      critical: ['حرج', 'يغيّر المعنى أو يضلّل القارئ'],
      major: ['كبير', 'يعيق القراءة، ويبقى المعنى مفهومًا'],
      minor: ['بسيط', 'خطأ موضوعي لا يؤثر في الفهم'],
      neutral: ['محايد', 'تفضيل أو ملاحظة، ولا يُحتسب خطأً'],
    },
    sampleNote: 'الأخطاء المدرجة أدناه عيّنة تمثيلية مختارة من الوثيقة كاملةً.',
    col: { page: 'الصفحة', line: 'السطر', sentence: 'الجملة (مع تظليل الخطأ)', fix: 'التصحيح المقترح', reason: 'سبب الخطأ', level: 'الشدة', left: 'العمود الأيسر', right: 'العمود الأيمن' },
    noRows: 'لم يُختر أي خطأ لهذا التقرير.',
    rec: { accepted: 'مقبول كما قُدِّم', minor: 'يتطلب مراجعة لغوية طفيفة', major: 'يتطلب مراجعة لغوية جوهرية' },
    name: 'الاسم', signature: 'التوقيع', verify: 'تحقّق من هذا التقرير',
  },
  tr: {
    footer: 'İngilizce Düzelti Raporu', page: 'Sayfa', of: '/',
    title: 'İNGİLİZCE DÜZELTİ RAPORU', subtitle: 'Sunulan akademik metnin dil incelemesi',
    standards: 'İnceleme standartları: Editors Canada PES (kapsam) · ERRANT (hata türleri) · MQM, uyarlanmış (önem düzeyleri)',
    unit: 'Fakülte / Bölüm', reportNo: 'Rapor No.', date: 'Tarih',
    sec: { info: 'Belge Bilgileri', summary: 'Hata Özeti', details: 'Hata Ayrıntıları', recommendation: 'Nihai Öneri', reviewer: 'İnceleyen' },
    info: { title: 'Makale başlığı', description: 'Açıklama', authors: 'Yazar(lar)', department: 'Fakülte / Bölüm', submission: 'Gönderim tarihi' },
    editingLevel: 'Düzenleme düzeyi', levels: ['Hafif (Light)', 'Orta (Medium)', 'Ağır (Heavy)'],
    sevLevel: 'Önem düzeyi', definition: 'Tanım (MQM’den uyarlanmıştır)', count: 'Hata sayısı', total: 'Toplam',
    severity: {
      critical: ['Kritik', 'Anlamı değiştirir veya okuru yanıltır'],
      major: ['Büyük', 'Okumayı zorlaştırır; anlam yine de anlaşılır'],
      minor: ['Küçük', 'Anlamı etkilemeyen nesnel bir hata'],
      neutral: ['Nötr', 'Tercih veya not; hata sayılmaz'],
    },
    sampleNote: 'Aşağıdaki hatalar, belgenin tamamından seçilmiş temsili bir örnektir.',
    col: { page: 'Sayfa', line: 'Satır', sentence: 'Cümle (hata vurgulanmış)', fix: 'Önerilen düzeltme', reason: 'Neden', level: 'Önem', left: 'sol sütun', right: 'sağ sütun' },
    noRows: 'Rapor için hata seçilmedi.',
    rec: { accepted: 'Sunulduğu haliyle kabul', minor: 'Küçük dil düzeltmesi gerekli', major: 'Kapsamlı dil düzeltmesi gerekli' },
    name: 'Ad Soyad', signature: 'İmza', verify: 'Bu raporu doğrulayın',
  },
};

export const SEVERITY_ORDER: Severity[] = ['critical', 'major', 'minor', 'neutral'];
export const REC_ORDER: Recommendation[] = ['accepted', 'minor', 'major'];
