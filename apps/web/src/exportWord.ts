/**
 * Word (.docx) export of the report, built on the device (the document never leaves it).
 * The academic report follows the University of Aleppo model; the Global-Proof report is
 * written in the interface language (right to left for Arabic).
 */
import {
  AlignmentType, BorderStyle, Document, Footer, HighlightColor, ImageRun, Packer, PageNumber, Paragraph, ShadingType,
  Table, TableCell, TableRow, TextRun, WidthType, type IParagraphOptions,
} from 'docx';
import type { Finding, LevelSample, Severity } from '@tadqeeq/core';
import { categoryOf } from '@tadqeeq/core';
import type { Catalogue } from '@tadqeeq/i18n';
import { RECOMMENDATIONS, SAMPLE_NOTE, SEVERITIES, STANDARDS_LINE, fmtDate, rowParts, type AcademicData } from './components/AcademicReport';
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

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
const footer = (label: string) => new Footer({
  children: [p([t(`${label}  |  Page `, { size: 16, color: '999999' }), new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 16, color: '999999' }),
    t(' of ', { size: 16, color: '999999' }), new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: '999999' })], { alignment: AlignmentType.CENTER })],
});

/** The academic report as .docx. */
export async function academicDocx(d: AcademicData): Promise<Blob> {
  const [logo, sig, qr] = await Promise.all([imageBytes(d.letterhead.logoSrc), d.signature ? imageBytes(d.signature) : null, d.qr ? imageBytes(d.qr) : null]);
  const lh = d.letterhead;
  const header = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders,
    rows: [new TableRow({ children: [
      c([p(img(logo, 80, 80))], { width: { size: 16, type: WidthType.PERCENTAGE } }),
      c([
        ...(lh.name ? [p([t(lh.name, { bold: true, color: V, size: 32 })], { alignment: AlignmentType.CENTER })] : []),
        ...(lh.name2 ? [p([t(lh.name2, { bold: true, color: V, size: 28, rightToLeft: /[؀-ۿ]/.test(lh.name2) })], { alignment: AlignmentType.CENTER })] : []),
        p([t(`Faculty / Department: ${lh.unit || d.info.department || '........................'}`, { size: 18, color: '555555' })], { alignment: AlignmentType.CENTER }),
      ], { width: { size: 62, type: WidthType.PERCENTAGE } }),
      c([p([t('Report No.:', { size: 16, color: '555555' })]), p([t(d.reference, { size: 16, bold: true })]),
        p([t('Date:', { size: 16, color: '555555' })]), p([t(fmtDate(d.date), { size: 16, bold: true })])], { width: { size: 22, type: WidthType.PERCENTAGE } }),
    ] })],
  });
  const info = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders,
    rows: ([['Article title', d.info.title], ['Description', d.info.description], ['Author(s)', d.info.authors],
      ['Faculty / Department', d.info.department], ['Submission date', d.info.submission]] as [string, string][]).map(([k, v]) => new TableRow({ children: [
      c([p([t(k, { bold: true, size: 18 })])], { width: { size: 30, type: WidthType.PERCENTAGE }, shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' } }),
      c([p([t(v || '........................................', { size: 18, color: v ? '000000' : '999999' })])]),
    ] })),
  });
  const total = d.counts.critical + d.counts.major + d.counts.minor + d.counts.neutral;
  const summary = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders,
    rows: [
      new TableRow({ tableHeader: true, children: [headCell('Severity level', 22), headCell('Definition (adapted from MQM)'), headCell('No. of errors', 18, true)] }),
      ...SEVERITIES.map(([k, name, def]) => new TableRow({ children: [
        c([p([t(name, { bold: true, size: 18 })])]), c([p([t(def, { size: 17 })])]), c([p([t(String(d.counts[k]), { size: 18 })], { alignment: AlignmentType.CENTER })]),
      ] })),
      new TableRow({ children: [
        c([p([t('Total', { bold: true, size: 18 })])], { columnSpan: 2, shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' } }),
        c([p([t(String(total), { bold: true, size: 18 })], { alignment: AlignmentType.CENTER })], { shading: { type: ShadingType.CLEAR, fill: SOFT, color: 'auto' } }),
      ] }),
    ],
  });
  const sevName = (s: Severity) => SEVERITIES.find(([k]) => k === s)?.[1] ?? s;
  const details = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders,
    rows: [
      new TableRow({ tableHeader: true, children: [headCell('#', 5, true), headCell('Page', 7, true), headCell('Line', 7, true),
        headCell('Sentence (error highlighted)', 47), headCell('Suggested correction', 22), headCell('Level', 12, true)] }),
      ...(d.rows.length ? d.rows.map((f, i) => {
        const r = rowParts(f);
        return new TableRow({ cantSplit: true, children: [
          c([p([t(String(i + 1), { size: 17 })], { alignment: AlignmentType.CENTER })]),
          c([p([t(String(f.location?.page ?? ''), { size: 17 })], { alignment: AlignmentType.CENTER })]),
          c([p([t(String(f.location?.line ?? ''), { size: 17 })], { alignment: AlignmentType.CENTER })]),
          c([p([t(r.before, { size: 17 }), t(r.error, { size: 17, bold: true, highlight: HighlightColor.YELLOW }), t(r.after, { size: 17 })])]),
          c([p([t(r.fix, { size: 17 })])]),
          c([p([t(sevName(f.severity), { size: 17 })], { alignment: AlignmentType.CENTER })]),
        ] });
      }) : [new TableRow({ children: [c([p([t('No errors selected for the report.', { size: 17, color: '777777' })], { alignment: AlignmentType.CENTER })], { columnSpan: 6 })] })]),
    ],
  });
  const reviewer = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders,
    rows: [new TableRow({ children: [
      c([p([t('Name', { bold: true })]), ...(d.name ?? '').split('\n').map((s) => p([t(s)]))], { width: { size: 36, type: WidthType.PERCENTAGE } }),
      c([p([t('Signature', { bold: true })]), p(img(sig, 150, 55))], { width: { size: 30, type: WidthType.PERCENTAGE } }),
      c([p([t('Date', { bold: true })]), p([t(fmtDate(d.date))])], { width: { size: 18, type: WidthType.PERCENTAGE } }),
      c([p(img(qr, 70, 70), { alignment: AlignmentType.CENTER }), ...(qr ? [p([t('Verify this report', { size: 14, color: '777777' })], { alignment: AlignmentType.CENTER })] : [])],
        { width: { size: 16, type: WidthType.PERCENTAGE } }),
    ] })],
  });
  const doc = new Document({
    creator: 'Global-Proof', title: 'English Proofreading Report', styles: { default: { document: { run: { font: FONT, size: 20 } } } },
    sections: [{
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1134, right: 1134 } } },
      footers: { default: footer('English Proofreading Report') },
      children: [
        header,
        p([], { border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: V, space: 1 } } }),
        p([t('ENGLISH PROOFREADING REPORT', { bold: true, color: V, size: 30 })], { alignment: AlignmentType.CENTER, spacing: { before: 200, after: 40 } }),
        p([t('Language review of submitted academic material', { italics: true, color: '555555', size: 18 })], { alignment: AlignmentType.CENTER }),
        p([t(STANDARDS_LINE, { italics: true, color: '666666', size: 16 })], { alignment: AlignmentType.CENTER }),
        section(1, 'Document Information'), info,
        section(2, 'Summary of Errors'), summary,
        section(3, 'Error Details'), p([t(SAMPLE_NOTE, { italics: true, color: '555555', size: 17 })]), details,
        section(4, 'Final Recommendation'),
        ...RECOMMENDATIONS.map(([k, label]) => p([t(`${d.recommendation === k ? '☒' : '☐'}  ${label}`)])),
        section(5, 'Reviewer'), reviewer,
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

export async function saveDocx(blob: Promise<Blob>, name: string) { download(await blob, name); }
