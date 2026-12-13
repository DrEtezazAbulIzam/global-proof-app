// Builds the public site: landing page, privacy and terms in three languages, sitemap and robots.
// Arabic lives at /, English at /en/, Turkish at /tr/. Output: apps/landing/dist
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, 'dist');
const SITE = (process.env.PUBLIC_URL || 'https://tadqeeq.elcdt.com').replace(/\/$/, '');
const WHATSAPP = '963934618750';
const YEAR = new Date().getFullYear();

const LANGS = {
  ar: {
    path: '/', dir: 'rtl', name: 'العربية', locale: 'ar_SY',
    title: 'Global-Proof — التدقيق اللغوي للملفات الإنجليزية مع تقرير موقّع',
    description: 'تدقيق ملفات PDF الإنجليزية على أربعة مستويات مهنية، مع تقرير موقّع ورمز QR للتحقق. تدقيق فوري على الجهاز وتحليل متقدم بالذكاء الاصطناعي.',
    nav: { features: 'الميزات', how: 'طريقة العمل', levels: 'المستويات', faq: 'الأسئلة الشائعة', open: 'فتح التطبيق' },
    hero: { badge: 'PDF · English', title: 'تدقيق لغوي مهني للملفات الإنجليزية', sub: 'اختيار الملف يكفي: تُكتشف الأخطاء على أربعة مستويات، ويصدر تقرير موقّع يمكن التحقق منه برمز QR.', cta: 'ابدأ الآن مجاناً', alt: 'طريقة العمل' },
    features: [
      ['bolt', 'تدقيق فوري', 'الإملاء والترقيم والقواعد في ثوانٍ، على الجهاز نفسه، والملف لا يغادره.'],
      ['layers', 'أربعة مستويات مهنية', 'من التدقيق النهائي إلى التحرير البنيوي، مستندة إلى المعايير المهنية للتحرير.'],
      ['sparkle', 'تحليل بالذكاء الاصطناعي', 'اقتراحات لصياغة أوضح وملاحظات على تنظيم المستند في المستويين 3 و4.'],
      ['seal', 'تقرير موقّع وموثّق', 'اسم المدقق وتوقيعه والتاريخ ودرجة الجودة، مع رمز QR يثبت صحة التقرير.'],
      ['chart', 'إحصائيات واضحة', 'عدد الأخطاء لكل مستوى وشدتها وكثافتها، وسجل كامل للتقارير.'],
      ['globe', 'ثلاث لغات', 'واجهة بالعربية والإنجليزية والتركية، على الهاتف والحاسوب.'],
    ],
    howTitle: 'ثلاث خطوات فقط',
    steps: [['اختيار الملف', 'ملف PDF بالإنجليزية، ويبدأ التدقيق تلقائياً.'], ['مراجعة النتيجة', 'عدد الأخطاء لكل مستوى، مع تحديد ما يظهر في التقرير.'], ['حفظ التقرير', 'تقرير موقّع جاهز للطباعة أو الإرسال.']],
    levelsTitle: 'مستويات مستندة إلى معايير عالمية',
    levels: [
      ['التدقيق النهائي', 'الإملاء والأخطاء الطباعية والترقيم والأحرف الكبيرة.', 'فوري'],
      ['تحرير النص', 'القواعد والاتساق والمصطلحات الطبية.', 'فوري'],
      ['التحرير الأسلوبي', 'الوضوح والإيجاز والمستوى اللغوي وانسياب النص.', 'ذكاء اصطناعي'],
      ['التحرير البنيوي', 'ترتيب الأفكار والانتقالات والعناوين.', 'ذكاء اصطناعي'],
    ],
    levelsNote: 'تستند المستويات إلى المعايير المهنية للتحرير الصادرة عن Editors Canada (2024)، وتستند أنواع الأخطاء وشدتها إلى تصنيف MQM والمعيار ISO 5060:2024.',
    faqTitle: 'الأسئلة الشائعة',
    faq: [
      ['هل يُرفع الملف إلى الخادم؟', 'لا. المستويان 1 و2 يعملان على الجهاز نفسه. وفي التحليل المتقدم (3 و4) يُرسَل النص فقط، ويُحذف فور انتهاء التحليل.'],
      ['كيف يتحقق الآخرون من التقرير؟', 'كل تقرير يحمل رقماً مرجعياً ورمز QR يفتح صفحة التحقق، ويمكن فيها مطابقة الملف نفسه.'],
      ['هل يمكن اختيار الأخطاء التي تظهر في التقرير؟', 'نعم، بعدد محدد لكل مستوى موزع على كامل الملف، أو بتحديدها يدوياً.'],
      ['هل تدعم الملفات الممسوحة ضوئياً؟', 'يُدقَّق النص الموجود في الملف. والصفحات التي هي صور فقط يُشار إليها في النتيجة والتقرير.'],
    ],
    ctaTitle: 'جاهز للتدقيق؟', ctaText: 'إنشاء حساب يستغرق دقيقة، والتوقيع يُحفظ لجميع التقارير.',
    footer: { privacy: 'سياسة الخصوصية', terms: 'شروط الاستخدام', support: 'الدعم عبر واتساب', standards: 'المعايير المعتمدة' },
    privacy: {
      title: 'سياسة الخصوصية', updated: 'آخر تحديث', sections: [
        ['البيانات التي تُحفظ', 'الاسم والبريد الإلكتروني وكلمة المرور (مشفّرة) والتوقيع الإلكتروني عند إضافته، وأسماء الأجهزة المسجّلة الدخول.'],
        ['الملفات والنصوص', 'يُدقَّق الملف في المستويين 1 و2 على الجهاز نفسه ولا يُرفع. وفي المستويين 3 و4 يُرسَل نص الملف فقط إلى خوادم «Global-Proof» الخاصة، ويُحذف فور انتهاء التحليل، ولا يُستخدم لتدريب أي نموذج.'],
        ['التقارير', 'عند حفظ التقرير تُسجَّل بياناته الوصفية فقط: الرقم المرجعي واسم الملف وبصمته الرقمية وعدد الصفحات والكلمات والدرجة واسم المدقق والتاريخ، لتمكين التحقق منه. ولا يُحفظ محتوى الملف.'],
        ['المشاركة', 'لا تُباع البيانات ولا تُشارك مع أي جهة. وتعرض صفحة التحقق العامة بيانات التقرير الوصفية فقط لمن يملك رقمه المرجعي.'],
        ['الحذف', 'يمكن إلغاء أي تقرير من سجل التقارير، ويمكن طلب حذف الحساب عبر صفحة الدعم.'],
      ],
    },
    terms: {
      title: 'شروط الاستخدام', updated: 'آخر تحديث', sections: [
        ['الخدمة', '«Global-Proof» أداة مساعدة للتدقيق اللغوي للنصوص الإنجليزية، تقترح تصحيحات وتصدر تقارير.'],
        ['المسؤولية', 'النتائج اقتراحات آلية قد لا تكون كاملة الدقة، والمدقق مسؤول عن مراجعتها واعتماد التقرير الذي يوقّعه.'],
        ['الحساب', 'الحساب شخصي، ويُحفظ أمان كلمة المرور على مسؤولية صاحبه. ويجوز إيقاف أي حساب يُساء استخدامه.'],
        ['التقارير والتحقق', 'يُعد التقرير موثقاً ما دام مسجّلاً وغير ملغى، وتبيّن صفحة التحقق حالته.'],
        ['التعديل', 'قد تُحدَّث هذه الشروط، ويُعمل بالنسخة المنشورة على هذه الصفحة.'],
      ],
    },
  },
  en: {
    path: '/en/', dir: 'ltr', name: 'English', locale: 'en_GB',
    title: 'Global-Proof — English proofreading with a signed report',
    description: 'Proofread English PDF files on four professional levels, with a signed report and a QR code for verification. Instant on-device checks and advanced AI analysis.',
    nav: { features: 'Features', how: 'How it works', levels: 'Levels', faq: 'FAQ', open: 'Open the app' },
    hero: { badge: 'PDF · English', title: 'Professional proofreading for English files', sub: 'Just choose the file: errors are found on four levels, and a signed report is issued that anyone can verify by QR code.', cta: 'Start now for free', alt: 'How it works' },
    features: [
      ['bolt', 'Instant check', 'Spelling, punctuation and grammar in seconds, on the device itself; the file never leaves it.'],
      ['layers', 'Four professional levels', 'From proofreading to structural editing, based on professional editorial standards.'],
      ['sparkle', 'AI analysis', 'Clearer wording and notes on organisation for levels 3 and 4.'],
      ['seal', 'Signed, verifiable report', 'Reviewer, signature, date and quality score, with a QR code that proves the report is genuine.'],
      ['chart', 'Clear statistics', 'Errors per level, severity and density, and the full history of reports.'],
      ['globe', 'Three languages', 'Arabic, English and Turkish interface, on phone and computer.'],
    ],
    howTitle: 'Just three steps',
    steps: [['Choose the file', 'An English PDF; the check starts by itself.'], ['Review the result', 'Errors per level, and what goes into the report.'], ['Save the report', 'A signed report, ready to print or send.']],
    levelsTitle: 'Levels based on international standards',
    levels: [
      ['Proofreading', 'Spelling, typing mistakes, punctuation and capital letters.', 'Instant'],
      ['Copy editing', 'Grammar, consistency and medical terminology.', 'Instant'],
      ['Stylistic editing', 'Clarity, concision, register and flow.', 'AI'],
      ['Structural editing', 'Order of ideas, transitions and headings.', 'AI'],
    ],
    levelsNote: 'Levels are based on the Professional Editorial Standards of Editors Canada (2024); error types and severity are based on MQM and ISO 5060:2024.',
    faqTitle: 'Frequently asked questions',
    faq: [
      ['Is the file uploaded to a server?', 'No. Levels 1 and 2 run on the device itself. For advanced analysis (3 and 4) only the text is sent, and it is deleted as soon as the analysis ends.'],
      ['How do others verify a report?', 'Each report has a reference number and a QR code that opens the verification page, where the file itself can be matched.'],
      ['Can I choose which errors appear in the report?', 'Yes: a number per level spread over the whole file, or picked one by one.'],
      ['Are scanned files supported?', 'The text in the file is checked. Pages that are only images are listed in the result and the report.'],
    ],
    ctaTitle: 'Ready to proofread?', ctaText: 'Creating an account takes a minute, and the signature is kept for all reports.',
    footer: { privacy: 'Privacy policy', terms: 'Terms of use', support: 'Support on WhatsApp', standards: 'Standards used' },
    privacy: {
      title: 'Privacy policy', updated: 'Last updated', sections: [
        ['Data kept', 'Name, email, password (hashed), the e-signature once added, and the names of signed-in devices.'],
        ['Files and text', 'For levels 1 and 2 the file is checked on the device itself and is not uploaded. For levels 3 and 4 only the text is sent to Global-Proof\'s own servers; it is deleted as soon as the analysis ends and is never used to train any model.'],
        ['Reports', 'When a report is saved only its metadata is registered: reference, file name and fingerprint, pages, words, score, reviewer and date, so it can be verified. The content of the file is never stored.'],
        ['Sharing', 'Data is not sold or shared. The public verification page shows a report\'s metadata only to someone who has its reference number.'],
        ['Deletion', 'Any report can be withdrawn from the report history, and account deletion can be requested through support.'],
      ],
    },
    terms: {
      title: 'Terms of use', updated: 'Last updated', sections: [
        ['The service', 'Global-Proof is an assistant for proofreading English texts; it suggests corrections and issues reports.'],
        ['Responsibility', 'Results are automatic suggestions and may not be fully accurate; the reviewer is responsible for checking them and for the report they sign.'],
        ['Account', 'Accounts are personal and password security is the owner\'s responsibility. Accounts that are misused may be disabled.'],
        ['Reports and verification', 'A report is valid while it is registered and not withdrawn; the verification page shows its status.'],
        ['Changes', 'These terms may be updated; the version published on this page applies.'],
      ],
    },
  },
  tr: {
    path: '/tr/', dir: 'ltr', name: 'Türkçe', locale: 'tr_TR',
    title: 'Global-Proof — İmzalı raporla İngilizce metin denetimi',
    description: 'İngilizce PDF dosyalarını dört mesleki düzeyde denetleyin; imzalı rapor ve doğrulama için QR kod. Cihazda anında denetim ve gelişmiş yapay zekâ analizi.',
    nav: { features: 'Özellikler', how: 'Nasıl çalışır', levels: 'Düzeyler', faq: 'SSS', open: 'Uygulamayı aç' },
    hero: { badge: 'PDF · English', title: 'İngilizce dosyalar için profesyonel denetim', sub: 'Dosyayı seçmek yeterli: hatalar dört düzeyde bulunur ve QR kodla doğrulanabilen imzalı bir rapor hazırlanır.', cta: 'Ücretsiz başlayın', alt: 'Nasıl çalışır' },
    features: [
      ['bolt', 'Anında denetim', 'Yazım, noktalama ve dil bilgisi saniyeler içinde, cihazın kendisinde; dosya cihazdan çıkmaz.'],
      ['layers', 'Dört mesleki düzey', 'Son okumadan yapısal düzenlemeye, mesleki editörlük standartlarına dayalı.'],
      ['sparkle', 'Yapay zekâ analizi', '3. ve 4. düzeylerde daha açık ifadeler ve düzene ilişkin notlar.'],
      ['seal', 'İmzalı, doğrulanabilir rapor', 'Denetçi, imza, tarih ve kalite puanı; raporun gerçekliğini kanıtlayan QR kod.'],
      ['chart', 'Açık istatistikler', 'Düzeye göre hatalar, önem derecesi ve yoğunluk; raporların tam geçmişi.'],
      ['globe', 'Üç dil', 'Arapça, İngilizce ve Türkçe arayüz; telefonda ve bilgisayarda.'],
    ],
    howTitle: 'Yalnızca üç adım',
    steps: [['Dosyayı seçin', 'İngilizce bir PDF; denetim kendiliğinden başlar.'], ['Sonucu inceleyin', 'Düzeye göre hatalar ve raporda neyin yer alacağı.'], ['Raporu kaydedin', 'Yazdırmaya veya göndermeye hazır imzalı rapor.']],
    levelsTitle: 'Uluslararası standartlara dayalı düzeyler',
    levels: [
      ['Son okuma', 'Yazım, yazım hataları, noktalama ve büyük harfler.', 'Anında'],
      ['Metin düzeltme', 'Dil bilgisi, tutarlılık ve tıbbi terimler.', 'Anında'],
      ['Üslup düzenleme', 'Açıklık, özlülük, üslup düzeyi ve akış.', 'Yapay zekâ'],
      ['Yapısal düzenleme', 'Fikirlerin sırası, geçişler ve başlıklar.', 'Yapay zekâ'],
    ],
    levelsNote: 'Düzeyler Editors Canada Mesleki Editörlük Standartlarına (2024), hata türleri ve önem dereceleri MQM ve ISO 5060:2024\'e dayanır.',
    faqTitle: 'Sık sorulan sorular',
    faq: [
      ['Dosya sunucuya yüklenir mi?', 'Hayır. 1. ve 2. düzeyler cihazın kendisinde çalışır. Gelişmiş analizde (3 ve 4) yalnızca metin gönderilir ve analiz biter bitmez silinir.'],
      ['Başkaları raporu nasıl doğrular?', 'Her raporun bir referans numarası ve doğrulama sayfasını açan bir QR kodu vardır; orada dosyanın kendisi de eşleştirilebilir.'],
      ['Raporda hangi hataların yer alacağını seçebilir miyim?', 'Evet: düzey başına tüm dosyaya yayılmış belirli bir sayı ya da tek tek seçim.'],
      ['Taranmış dosyalar destekleniyor mu?', 'Dosyadaki metin denetlenir. Yalnızca görüntüden oluşan sayfalar sonuçta ve raporda belirtilir.'],
    ],
    ctaTitle: 'Denetime hazır mısınız?', ctaText: 'Hesap oluşturmak bir dakika sürer; imza tüm raporlar için saklanır.',
    footer: { privacy: 'Gizlilik politikası', terms: 'Kullanım koşulları', support: 'WhatsApp destek', standards: 'Kullanılan standartlar' },
    privacy: {
      title: 'Gizlilik politikası', updated: 'Son güncelleme', sections: [
        ['Saklanan veriler', 'Ad, e-posta, parola (şifrelenmiş), eklendiğinde e-imza ve oturum açık cihazların adları.'],
        ['Dosyalar ve metin', '1. ve 2. düzeylerde dosya cihazın kendisinde denetlenir ve yüklenmez. 3. ve 4. düzeylerde yalnızca metin Global-Proof\'in kendi sunucularına gönderilir; analiz biter bitmez silinir ve hiçbir modelin eğitiminde kullanılmaz.'],
        ['Raporlar', 'Rapor kaydedildiğinde doğrulanabilmesi için yalnızca üst verileri kaydedilir: referans, dosya adı ve parmak izi, sayfa, kelime, puan, denetçi ve tarih. Dosyanın içeriği saklanmaz.'],
        ['Paylaşım', 'Veriler satılmaz veya paylaşılmaz. Herkese açık doğrulama sayfası, bir raporun üst verilerini yalnızca referans numarasına sahip olana gösterir.'],
        ['Silme', 'Her rapor rapor geçmişinden geri çekilebilir; hesabın silinmesi destek üzerinden istenebilir.'],
      ],
    },
    terms: {
      title: 'Kullanım koşulları', updated: 'Son güncelleme', sections: [
        ['Hizmet', 'Global-Proof, İngilizce metinlerin denetimine yardımcı olan, düzeltme öneren ve rapor hazırlayan bir araçtır.'],
        ['Sorumluluk', 'Sonuçlar otomatik önerilerdir ve tam doğru olmayabilir; denetçi bunları kontrol etmekten ve imzaladığı rapordan sorumludur.'],
        ['Hesap', 'Hesaplar kişiseldir ve parola güvenliği sahibinin sorumluluğundadır. Kötüye kullanılan hesaplar devre dışı bırakılabilir.'],
        ['Raporlar ve doğrulama', 'Rapor, kayıtlı olduğu ve geri çekilmediği sürece geçerlidir; doğrulama sayfası durumunu gösterir.'],
        ['Değişiklikler', 'Bu koşullar güncellenebilir; bu sayfada yayımlanan sürüm geçerlidir.'],
      ],
    },
  },
};

const ICONS = {
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  layers: '<path d="m12 2 10 6-10 6L2 8z"/><path d="m2 13 10 6 10-6"/><path d="m2 17.5 10 6 10-6" opacity=".55"/>',
  sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  seal: '<circle cx="12" cy="10" r="7"/><path d="m8.5 10 2.4 2.4 4.6-4.8" fill="none" stroke="#311B42" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 16l-1.5 6 5.5-3 5.5 3L16 16"/>',
  chart: '<rect x="3" y="12" width="4" height="9" rx="1"/><rect x="10" y="7" width="4" height="14" rx="1"/><rect x="17" y="3" width="4" height="18" rx="1"/>',
  globe: '<circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="2"/><path d="M2 12h20M12 2c3 3 4.5 6.5 4.5 10S15 19 12 22c-3-3-4.5-6.5-4.5-10S9 5 12 2z" fill="none" stroke="currentColor" stroke-width="2"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" width="26" height="26" fill="currentColor" aria-hidden="true">${ICONS[k]}</svg>`;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const CSS = `
:root{--v:#311B42;--vd:#1D0F29;--vm:#703E98;--vs:#F3EDF8;--l:#E4F23A;--ink:#14112B;--mut:#5E5368}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font-family:Tajawal,Inter,system-ui,"Segoe UI",Tahoma,sans-serif;color:var(--ink);line-height:1.8;
background:radial-gradient(900px 500px at 0% -10%,rgba(187,151,216,.45),transparent 60%),radial-gradient(700px 420px at 100% 0%,rgba(228,242,58,.25),transparent 60%),linear-gradient(180deg,#F7F3FB,#fff 70%)}
a{color:inherit}.wrap{max-width:1080px;margin:0 auto;padding:0 20px}
header{position:sticky;top:0;z-index:5;background:linear-gradient(120deg,var(--vd),var(--v) 45%,var(--vm));border-bottom:3px solid var(--l);color:#fff}
.bar{display:flex;align-items:center;gap:14px;min-height:64px}.brand{display:flex;align-items:center;gap:10px;font-weight:800;font-size:1.2rem;text-decoration:none}
.brand img{width:34px;height:34px;border-radius:8px;background:rgba(255,255,255,.12);padding:2px}
nav{display:flex;gap:18px;margin-inline-start:auto;align-items:center}nav a{text-decoration:none;opacity:.88;font-weight:500}nav a:hover{opacity:1}
.langs{display:flex;gap:4px;background:rgba(255,255,255,.1);padding:4px;border-radius:999px}.langs a{padding:4px 10px;border-radius:999px;font-size:.85rem;text-decoration:none}.langs a.on{background:var(--l);color:var(--ink);font-weight:700}
.btn{display:inline-flex;align-items:center;gap:8px;padding:12px 26px;border-radius:999px;font-weight:800;text-decoration:none;font-size:1.05rem;transition:transform .15s}
.btn:active{transform:scale(.98)}.btn.lime{background:var(--l);color:var(--ink);box-shadow:0 10px 24px -12px #9AA800}.btn.ghost{border:1.5px solid rgba(255,255,255,.5);color:#fff}
.btn.dark{background:var(--v);color:#fff}
.hero{background:radial-gradient(900px 420px at 50% -20%,#4A2A63 0%,var(--v) 60%,var(--vd) 100%);color:#fff;text-align:center;padding:72px 0 96px}
.chip{display:inline-block;background:var(--l);color:var(--ink);font-weight:800;padding:4px 14px;border-radius:999px;font-size:.9rem;margin-bottom:18px}
.hero h1{font-size:clamp(1.8rem,4.6vw,3rem);line-height:1.5;margin:0 auto 14px;max-width:760px;text-wrap:balance}
.hero p{font-size:clamp(1rem,2.2vw,1.2rem);opacity:.9;max-width:640px;margin:0 auto 28px;line-height:2}
.cta{display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
section{padding:72px 0}h2{font-size:clamp(1.5rem,3.4vw,2.1rem);text-align:center;margin:0 0 36px;line-height:1.5}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:18px}
.card{background:#fff;border:1.5px solid rgba(112,62,152,.16);border-radius:20px;padding:24px;box-shadow:0 18px 40px -26px rgba(49,27,66,.4);position:relative;overflow:hidden}
.card.ac::before{content:"";position:absolute;inset-inline:0;top:0;height:5px;background:linear-gradient(90deg,var(--v),var(--vm) 55%,var(--l))}
.ico{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;background:var(--l);color:var(--v);margin-bottom:12px}
.card h3{margin:0 0 6px;font-size:1.15rem}.card p{margin:0;color:var(--mut)}
.steps{counter-reset:s}.step .n{width:44px;height:44px;border-radius:14px;background:var(--v);color:#fff;display:grid;place-items:center;font-weight:800;margin-bottom:10px}
.lv{display:flex;gap:14px;align-items:flex-start}.lv .n{flex:0 0 42px;height:42px;border-radius:13px;background:var(--vs);color:var(--v);display:grid;place-items:center;font-weight:800}
.tag{display:inline-block;font-size:.8rem;font-weight:700;padding:2px 10px;border-radius:999px;margin-top:6px}.tag.i{background:rgba(228,242,58,.6)}.tag.a{background:rgba(112,62,152,.12);color:var(--v)}
.note{text-align:center;color:var(--mut);max-width:760px;margin:22px auto 0;font-size:.95rem}
details{background:#fff;border:1.5px solid rgba(112,62,152,.16);border-radius:16px;padding:16px 20px;margin-bottom:12px}
summary{cursor:pointer;font-weight:800;list-style:none;display:flex;justify-content:space-between;gap:10px}summary::after{content:"+";font-size:1.3rem;color:var(--vm)}details[open] summary::after{content:"–"}
details p{margin:10px 0 0;color:var(--mut)}
.final{background:linear-gradient(120deg,var(--vd),var(--v) 50%,var(--vm));color:#fff;border-radius:28px;text-align:center;padding:48px 24px}
.final h2{margin-bottom:10px}.final p{opacity:.9;margin:0 0 24px}
footer{padding:36px 0 48px;color:var(--mut);font-size:.95rem}footer .links{display:flex;gap:18px;flex-wrap:wrap;justify-content:center;margin-bottom:12px}footer p{text-align:center;margin:0}
.doc{max-width:760px;margin:48px auto;background:#fff;border-radius:22px;padding:32px;border:1.5px solid rgba(112,62,152,.16)}.doc h1{margin-top:0;line-height:1.5}.doc h2{text-align:start;font-size:1.2rem;margin:28px 0 8px}.doc p{color:#3d3548;margin:0}
@media(max-width:760px){nav .hide-sm{display:none}.hero{padding:48px 0 72px}section{padding:52px 0}.doc{margin:24px 16px;padding:22px}}
@media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}
`;

function head(L, code, title, desc, path) {
  const alt = Object.entries(LANGS).map(([k, x]) => `<link rel="alternate" hreflang="${k}" href="${SITE}${x.path}${path}">`).join('');
  return `<!doctype html><html lang="${code}" dir="${L.dir}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}"><meta name="theme-color" content="#311B42">
<link rel="canonical" href="${SITE}${L.path}${path}">${alt}<link rel="alternate" hreflang="x-default" href="${SITE}/${path}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Global-Proof"><meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${SITE}${L.path}${path}"><meta property="og:image" content="${SITE}/og.png">
<meta property="og:locale" content="${L.locale}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/icon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/app/fonts/tajawal-arabic-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/app/fonts/fonts.css"><link rel="stylesheet" href="/site.css"></head><body>`;
}

function header(L, code, path) {
  const langs = Object.entries(LANGS).map(([k, x]) => `<a href="${x.path}${path}" hreflang="${k}" lang="${k}"${k === code ? ' class="on"' : ''}>${x.name}</a>`).join('');
  const home = path ? L.path : '';
  return `<header><div class="wrap bar"><a class="brand" href="${L.path}"><img src="/icon-192.png" alt="">Global-Proof</a>
<nav><a class="hide-sm" href="${home}#features">${L.nav.features}</a><a class="hide-sm" href="${home}#how">${L.nav.how}</a><a class="hide-sm" href="${home}#faq">${L.nav.faq}</a>
<span class="langs">${langs}</span></nav></div></header>`;
}

function footer(L) {
  return `<footer><div class="wrap"><div class="links"><a href="${L.path}privacy.html">${L.footer.privacy}</a><a href="${L.path}terms.html">${L.footer.terms}</a>
<a href="/app/#/standards">${L.footer.standards}</a><a href="https://wa.me/${WHATSAPP}" rel="noopener">${L.footer.support}</a></div><p>© ${YEAR} Global-Proof</p></div></footer></body></html>`;
}

function landing(code) {
  const L = LANGS[code];
  const ld = { '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: 'Global-Proof', applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Android, iOS', description: L.description, url: `${SITE}${L.path}`, inLanguage: ['ar', 'en', 'tr'],
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' } };
  const faqLd = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: L.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) };
  return head(L, code, L.title, L.description, '') + header(L, code, '') + `
<main>
<div class="hero"><div class="wrap"><span class="chip">${L.hero.badge}</span><h1>${esc(L.hero.title)}</h1><p>${esc(L.hero.sub)}</p>
<div class="cta"><a class="btn lime" href="/app/">${L.hero.cta}</a><a class="btn ghost" href="#how">${L.hero.alt}</a></div></div></div>
<section id="features"><div class="wrap"><h2>${L.nav.features}</h2><div class="grid">
${L.features.map(([k, t, p]) => `<div class="card"><div class="ico">${icon(k)}</div><h3>${esc(t)}</h3><p>${esc(p)}</p></div>`).join('')}
</div></div></section>
<section id="how" style="padding-top:0"><div class="wrap"><h2>${L.howTitle}</h2><div class="grid steps">
${L.steps.map(([t, p], i) => `<div class="card ac step"><div class="n">${i + 1}</div><h3>${esc(t)}</h3><p>${esc(p)}</p></div>`).join('')}
</div></div></section>
<section id="levels" style="padding-top:0"><div class="wrap"><h2>${L.levelsTitle}</h2><div class="grid">
${L.levels.map(([t, p, tag], i) => `<div class="card lv"><div class="n">${i + 1}</div><div><h3>${esc(t)}</h3><p>${esc(p)}</p><span class="tag ${i < 2 ? 'i' : 'a'}">${esc(tag)}</span></div></div>`).join('')}
</div><p class="note">${esc(L.levelsNote)}</p></div></section>
<section id="faq" style="padding-top:0"><div class="wrap" style="max-width:820px"><h2>${L.faqTitle}</h2>
${L.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('')}
</div></section>
<section style="padding-top:0"><div class="wrap"><div class="final"><h2>${L.ctaTitle}</h2><p>${esc(L.ctaText)}</p><a class="btn lime" href="/app/#/signup">${L.hero.cta}</a></div></div></section>
</main>
<script type="application/ld+json">${JSON.stringify(ld)}</script><script type="application/ld+json">${JSON.stringify(faqLd)}</script>
` + footer(L);
}

function docPage(code, kind) {
  const L = LANGS[code];
  const d = L[kind];
  const date = new Intl.DateTimeFormat(code === 'ar' ? 'ar-SY-u-nu-latn' : code, { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date());
  return head(L, code, `${d.title} — Global-Proof`, d.sections[0][1], `${kind}.html`) + header(L, code, `${kind}.html`) + `
<main><article class="doc"><h1>${d.title}</h1><p style="color:var(--mut)">${d.updated}: ${date}</p>
${d.sections.map(([h, p]) => `<h2>${esc(h)}</h2><p>${esc(p)}</p>`).join('')}
</article></main>` + footer(L);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(here, 'static'), out, { recursive: true });
writeFileSync(join(out, 'site.css'), CSS.trim());
const urls = [];
for (const code of Object.keys(LANGS)) {
  const dir = join(out, LANGS[code].path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), landing(code));
  writeFileSync(join(dir, 'privacy.html'), docPage(code, 'privacy'));
  writeFileSync(join(dir, 'terms.html'), docPage(code, 'terms'));
  urls.push(LANGS[code].path, `${LANGS[code].path}privacy.html`, `${LANGS[code].path}terms.html`);
}
const today = new Date().toISOString().slice(0, 10);
writeFileSync(join(out, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${SITE}${u}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>${u.endsWith('/') ? '1.0' : '0.3'}</priority></url>`).join('\n')}
</urlset>
`);
writeFileSync(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /api/\nDisallow: /verify/\n\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`landing: ${urls.length} pages, sitemap and robots written to dist/`);
