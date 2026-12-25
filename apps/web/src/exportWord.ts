import { saveFile } from './saveFile';
/**
 * Word (.docx) export of the report, built on the device (the document never leaves it).
 * The academic report follows the University of Aleppo model in its report language; the Global-Proof report is
 * written in the interface language (right to left for Arabic).
 */
import {
  AlignmentType, BorderStyle, Document, VerticalAlign, Footer, HighlightColor, ImageRun, Packer, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableRow, TextRun, WidthType, type IParagraphOptions,
} from 'docx';
import type { Finding, LevelSample, Severity } from '@global-proof/core';
import { categoryOf } from '@global-proof/core';
import type { Catalogue } from '@global-proof/i18n';
import { fmtDate, rowParts, type AcademicData } from './components/AcademicReport';
import { ACADEMIC, letterheadNames, REC_ORDER, SEVERITY_ORDER } from './academicText';
import { suggestionText } from './components/ErrorMark';

const V = '311B42', LIME = 'E4F23A', GREY = 'BBBBBB', SOFT = 'F4F1F7', FONT = 'Arial';
const line = { style: BorderStyle.SINGLE, size: 4, color: GREY };
const borders = { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line };
const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };

async function imageBytes(src: string): Promise<{ data: Uint8Array; type: 'png' | 'jpg'; w: number; h: number } | null> {
  if (!src) return null;
  try {
    const blob = await (await fetch(src)).blob();
    const data = new Uint8Array(await blob.arrayBuffer());
    const bmp = await createImageBitmap(blob);
    return { data, type: blob.type.includes('jpeg') ? 'jpg' : 'png', w: bmp.width, h: bmp.height };
  } catch { return null; }
}
function img(i: Awaited<ReturnType<typeof imageBytes>>, maxW: number, maxH: number) {
  if (!i) return [];
  const k = Math.min(maxW / i.w, maxH / i.h);
  return [new ImageRun({ type: i.type, data: i.data, transformation: { width: Math.round(i.w * k), height: Math.round(i.h * k) } })];
}
const t = (text: string, o: Partial<ConstructorParameters<typeof TextRun>[0] & object> = {}) =>
  new TextRun({ text, font: FONT, size: 20, ...(o as object) });
const p = (children: (TextRun | ImageRun)[], o: IParagraphOptions = {}) => new Paragraph({ children, spacing: { after: 40 }, ...o });
const c = (children: Paragraph[], o: Record<string, unknown> = {}) => new TableCell({ children, margins: { top: 60, bottom: 60, left: 100, right: 100 }, ...o });
const headCell = (text: string, w?: number, center = false) => c([p([t(text, { bold: true, color: 'FFFFFF', size: 18 })], { alignment: center ? AlignmentType.CENTER : AlignmentType.LEFT })],
  { shading: { type: ShadingType.CLEAR, fill: V, color: 'auto' }, ...(w ? { width: { size: w, type: WidthType.PERCENTAGE } } : {}) });
const section = (n: number, title: string) => p([t(`${n}. ${title}`, { bold: true, color: V, size: 24 })],
  { spacing: { before: 260, after: 100 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: LIME, space: 2 } } });

/** Arial, as in the report template; Tajawal is embedded as the fallback for a computer without Arial. */
async function embeddedFonts() {
  try {
    const get = async (f: string) => new Uint8Array(await (await fetch(`${import.meta.env.BASE_URL}fonts/${f}`)).arrayBuffer());
    const [data, bold] = await Promise.all([get('tajawal-regular.ttf'), get('tajawal-bold.ttf')]);
    return [{ name: FONT, data: data as unknown as Buffer, bold: bold as unknown as Buffer }];
  } catch { return []; }
}

const download = (blob: Blob, name: string) => saveFile(blob, name);
const footer = (label: string, page = 'Page', of = 'of', rtl = false) => new Footer({
  children: [p([t(`${label}  |  ${page} `, { size: 16, color: '999999', rightToLeft: rtl }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '999999' }),
    t(` ${of} `, { size: 16, color: '999999', rightToLeft: rtl }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: '999999' })], { alignment: AlignmentType.CENTER, bidirectional: rtl })],
});

/** The academic report as .docx, in its report language (right to left for Arabic). */
export async function academicDocx(d: AcademicData): Promise<Blob> {
  const [logo, sig, qr] = await Promise.all([imageBytes(d.letterhead.logoSrc), d.signature ? imageBytes(d.signature) : null, d.qr ? imageBytes(d.qr) : null]);
  const lh = d.letterhead;
  const T = ACADEMIC[d.lang];
  const rtl = d.lang === 'ar';
  const START = rtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const isAr = (s: string) => /[\u0600-\u06FF]/.test(s);
  // text in the report language; English pieces (sentences, references) stay left to right
  const L = (s: string, o: object = {}) => t(s, { rightToLeft: rtl && isAr(s), ...o });
  const P = (children: (TextRun | ImageRun)[], o: IParagraphOptions = {}) => p(children, { bidirectional: rtl, alignment: START, ...o });
  const C = (children: (TextRun | ImageRun)[], o: IParagraphOptions = {}) => P(children, { alignment: AlignmentType.CENTER, ...o });
  const head = (text: string, w?: number, center = false) => c([P([L(text, { bold: true, color: 'FFFFFF', size: 18 })], center ? { alignment: AlignmentType.CENTER } : {})],
    { shading: { type: ShadingType.CLEAR, fill: V, color: 'auto' }, ...(w ? { width: { size: w, type: WidthType.PERCENTAGE } } : {}) });
  const sec = (n: number, title: string) => P([L(`${n}. ${title}`, { bold: true, color: V, size: 24 })],
    { spacing: { before: 260, after: 100 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: LIME, space: 2 } } });
  const pct = (n: number) => ({ width: { size: n, type: WidthType.PERCENTAGE } });

  // the logo, the name and the number/date share one middle line (vertically centred, no spacing that pushes one down)
  const mid = { verticalAlign: VerticalAlign.CENTER };
  const tight = { spacing: { before: 0, after: 0 } };
  const header = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders, visuallyRightToLeft: rtl,
    rows: [new TableRow({ children: [
      c([C(img(logo, 80, 80), tight)], { ...pct(16), ...mid }),
      c([
        ...letterheadNames(lh, d.lang).map((n, i) => C([L(n, { bold: true, color: V, size: i ? 34 : 40, rightToLeft: isAr(n) })], tight)),
        ...((lh.unit || d.info.department) ? [C([L(`${T.unit}: ${lh.unit || d.info.department}`, { size: 18, color: '555555' })], tight)] : []),
      ], { ...pct(62), ...mid }),
      c([P([L(`${T.reportNo}: `, { size: 16, color: '555555' }), t(d.reference, { size: 16, bold: true })], tight),
        P([L(`${T.date}: `, { size: 16, color: '555555' }), t(fmtDate(d.date), { size: 16, bold: true })], tight)], { ...pct(22), ...mid }),
    ] })],
  });
  // only what was filled in: an empty field is left out of the report
  const infoRows = ([[T.info.title, d.info.title], [T.info.description, d.info.description], [T.info.authors, d.info.authors],
    [T.info.department, d.info.department], [T.info.submission, d.info.submission], [T.editingLevel, d.showLevel ? T.levels[d.depth - 1] : '']] as [string, string][]).filter(([, v]) => v.trim());
  const info = infoRows.length ? new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders, visuallyRightToLeft: rtl,
    rows: infoRows.map(([k, v]) => new TableRow({ children: [
      c([P([L(k, { bold: true, size: 18 })])], { ...pct(30), shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' } }),
      c([v ? p([t(v, { size: 18, rightToLeft: isAr(v) })], { bidirectional: isAr(v), alignment: isAr(v) || rtl ? AlignmentType.RIGHT : START })
        : P([t('........................................', { size: 18, color: '999999' })])]),
    ] })),
  }) : null;
  const total = d.counts.critical + d.counts.major + d.counts.minor + d.counts.neutral;
  const summary = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders, visuallyRightToLeft: rtl,
    rows: [
      new TableRow({ tableHeader: true, children: [head(T.sevLevel, 22), head(T.definition), head(T.count, 18, true)] }),
      ...SEVERITY_ORDER.map((k) => new TableRow({ children: [
        c([P([L(T.severity[k][0], { bold: true, size: 18 })])]), c([P([L(T.severity[k][1], { size: 17 })])]),
        c([C([t(String(d.counts[k]), { size: 18 })])]),
      ] })),
      new TableRow({ children: [
        c([P([L(T.total, { bold: true, size: 18 })])], { columnSpan: 2, shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' } }),
        c([C([t(String(total), { bold: true, size: 18 })])], { shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' } }),
      ] }),
    ],
  });
  const details = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders, visuallyRightToLeft: rtl,
    rows: [
      new TableRow({ tableHeader: true, children: [head('#', 5, true), head(T.col.page, 9, true), head(T.col.line, 8, true),
        head(T.col.sentence, 36), head(T.col.fix, 16), head(T.col.reason, 18), head(T.col.level, 8, true)] }),
      ...(d.rows.length ? d.rows.map((f, i) => {
        const r = rowParts(f, d.lang);
        return new TableRow({ cantSplit: true, children: [
          c([C([t(String(i + 1), { size: 17 })])]),
          c([C([t(String(f.location?.page ?? ''), { size: 17 })])]),
          c([C([t(String(f.location?.line ?? ''), { size: 17 })])]),
          // the English sentence keeps its own direction
          c([p([t(r.before, { size: 17 }), t(r.error, { size: 17, bold: true, highlight: HighlightColor.YELLOW }), t(r.after, { size: 17 })], { alignment: AlignmentType.LEFT })]),
          c([p([L(r.fix, { size: 17 })], { bidirectional: rtl && isAr(r.fix), alignment: isAr(r.fix) ? AlignmentType.RIGHT : AlignmentType.LEFT })]),
          c([p([L(d.reasons[f.id] ?? '', { size: 16 })], { bidirectional: rtl && isAr(d.reasons[f.id] ?? ''), alignment: isAr(d.reasons[f.id] ?? '') ? AlignmentType.RIGHT : AlignmentType.LEFT })]),
          c([C([L(T.severity[f.severity][0], { size: 17 })])]),
        ] });
      }) : [new TableRow({ children: [c([C([L(T.noRows, { size: 17, color: '777777' })])], { columnSpan: 7 })] })]),
    ],
  });
  const reviewer = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders, visuallyRightToLeft: rtl,
    rows: [new TableRow({ children: [
      c([P([L(T.name, { bold: true })]), ...(d.name ?? '').split('\n').map((s) => p([t(s, { rightToLeft: isAr(s) })], { bidirectional: isAr(s), alignment: isAr(s) || rtl ? AlignmentType.RIGHT : START }))], pct(36)),
      c([P([L(T.signature, { bold: true })]), P(img(sig, 150, 55))], pct(30)),
      c([P([L(T.date, { bold: true })]), P([t(fmtDate(d.date))])], pct(18)),
      c([C(img(qr, 70, 70)), ...(qr ? [C([L(T.verify, { size: 14, color: '777777' })])] : [])], pct(16)),
    ] })],
  });
  const doc = new Document({
    fonts: await embeddedFonts(),
    creator: 'Global-Proof', title: T.footer, styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1134, right: 1134 } } },
      footers: { default: footer(T.footer, T.page, T.of, rtl) },
      children: [
        header,
        p([], { border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: V, space: 1 } } }),
        C([L(T.title, { bold: true, color: V, size: 36 })], { spacing: { before: 200, after: 40 } }),
        ...(info ? [sec(1, T.sec.info), info] : []),
        sec(2 - (info ? 0 : 1), T.sec.summary), summary,
        sec(3 - (info ? 0 : 1), T.sec.details), details,
        sec(4 - (info ? 0 : 1), T.sec.recommendation),
        ...REC_ORDER.map((k) => P([L(`${d.recommendation === k ? '☒' : '☐'}  ${T.rec[k]}`)])),
        sec(5 - (info ? 0 : 1), T.sec.reviewer), reviewer,
      ],
    }],
  });
  return Packer.toBlob(doc);
}

/** The Global-Proof report (interface language) as .docx. */
export async function standardDocx(o: {
  c: Catalogue; rtl: boolean; reference: string; fileName: string; pages: number; words: number; dialect: string;
  samples: LevelSample[]; counts: Record<Severity, number>; name: string | null; signature: string | null; date: string; qr: string;
  msg: (code: string, params: Record<string, string>) => string;
}): Promise<Blob> {
  const { c: cat, rtl } = o;
  const [sig, qr] = await Promise.all([o.signature ? imageBytes(o.signature) : null, o.qr ? imageBytes(o.qr) : null]);
  const al = rtl ? AlignmentType.RIGHT : AlignmentType.LEFT;
  const P = (children: (TextRun | ImageRun)[], opt: IParagraphOptions = {}) => p(children, { bidirectional: rtl, alignment: al, ...opt });
  const T = (s: string, opt: object = {}) => t(s, { rightToLeft: rtl, ...opt });
  const tables: (Paragraph | Table)[] = [];
  for (const s of o.samples) {
    tables.push(P([T(`${s.level}. ${cat.level[s.level].name} — ${s.total ? `${s.shown.length} / ${s.total}` : cat.report.noErrors}`, { bold: true, color: V, size: 24 })],
      { spacing: { before: 240, after: 80 } }));
    if (!s.shown.length) continue;
    tables.push(new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, borders, visuallyRightToLeft: rtl,
      rows: [
        new TableRow({ tableHeader: true, children: ['#', cat.report.page, cat.app.errorTypes, cat.report.severity, cat.report.sentence, cat.report.suggestion]
          .map((h, i) => headCell(h, [5, 9, 16, 11, 41, 18][i], i < 2)) }),
        ...s.shown.map((f: Finding, i) => {
          const r = rowParts(f);
          const fix = f.suggestions[0] === undefined ? '' : suggestionText(f.problem, f.suggestions[0], cat.app);
          return new TableRow({ cantSplit: true, children: [
            c([p([t(String(i + 1), { size: 17 })], { alignment: AlignmentType.CENTER })]),
            c([p([t(`${f.location?.page ?? ''}:${f.location?.line ?? ''}`, { size: 17 })], { alignment: AlignmentType.CENTER })]),
            c([P([T(cat.cat[categoryOf(f)], { size: 17 })])]),
            c([P([T(cat.severity[f.severity].name, { size: 17 })])]),
            c([p([t(r.before, { size: 17 }), t(r.error, { size: 17, bold: true, highlight: HighlightColor.YELLOW }), t(r.after, { size: 17 })]),
              P([T(o.msg(f.code, f.params), { size: 15, color: '666666' })])]),
            c([p([t(fix, { size: 17, bold: true })])]),
          ] });
        }),
      ],
    }));
  }
  const total = o.counts.critical + o.counts.major + o.counts.minor + o.counts.neutral;
  const doc = new Document({
    fonts: await embeddedFonts(),
    creator: 'Global-Proof', title: cat.report.title, styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1134, right: 1134 } } },
      footers: { default: footer('Global-Proof') },
      children: [
        P([T(cat.report.title, { bold: true, color: V, size: 36 })]),
        P([T(`Global-Proof · ${cat.app.tagline}`, { color: '555555', size: 18 })]),
        P([T(`${cat.report.reference}: `, { size: 18 }), t(o.reference, { bold: true, size: 18 })], { border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: LIME, space: 4 } } }),
        P([T(`${cat.report.document}: `, { bold: true }), t(o.fileName)], { spacing: { before: 200 } }),
        P([T(`${cat.report.pages}: ${o.pages} · ${cat.report.words}: ${o.words} · ${cat.report.language}: ${o.dialect}`)]),
        P([T(cat.app.statistics, { bold: true, color: V, size: 26 })], { spacing: { before: 240 } }),
        ...(['critical', 'major', 'minor', 'neutral'] as Severity[]).map((s) => P([T(`${cat.severity[s].name}: ${o.counts[s]}`)])),
        P([T(cat.app.foundErrors.replace('{n}', String(total)), { bold: true })]),
        P([T(cat.app.errorsList, { bold: true, color: V, size: 26 })], { spacing: { before: 240 } }),
        ...tables,
        P([T(`${cat.report.reviewer}: `, { bold: true }), T(o.name ?? '')], { spacing: { before: 300 } }),
        ...(sig ? [P([T(`${cat.report.signature}: `, { bold: true }), ...img(sig, 150, 55)])] : []),
        P([T(`${cat.report.date}: ${o.date}`)]),
        ...(qr ? [P(img(qr, 80, 80)), P([T(cat.report.verify, { size: 16, color: '777777' })])] : []),
      ],
    }],
  });
  return Packer.toBlob(doc);
}

export async function saveDocx(blob: Promise<Blob>, name: string) { await download(await blob, name); }
