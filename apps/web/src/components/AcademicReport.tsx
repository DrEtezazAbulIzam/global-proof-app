/**
 * The academic proofreading report (default template, after the University of Aleppo model):
 * letterhead, document information, summary by severity, a representative sample of errors,
 * the final recommendation and the reviewer. English by default; Arabic (right to left) or Turkish on request.
 */
import { Box } from '@mui/material';
import type { Finding, Severity } from '@global-proof/core';
import { LANGS } from '@global-proof/i18n';
import type { Letterhead } from '../api';
import { ACADEMIC, letterheadNames, REC_ORDER, SEVERITY_ORDER, type Recommendation, type ReportLang } from '../academicText';
import { suggestionText } from './ErrorMark';

export type { Recommendation, ReportLang } from '../academicText';

export interface AcademicData {
  reference: string;
  date: Date;
  lang: ReportLang;
  letterhead: Letterhead & { logoSrc: string };
  info: { title: string; description: string; authors: string; department: string; submission: string };
  /** the editing depth of the check: 1 light, 2 medium, 3 heavy */
  depth: 1 | 2 | 3;
  /** the editing level printed on the report (off by default) */
  showLevel?: boolean;
  counts: Record<Severity, number>;
  rows: Finding[];
  /** the reason printed for each finding, by id */
  reasons: Record<string, string>;
  recommendation: Recommendation;
  /** null: not shown on the report */
  name: string | null;
  signature: string | null;
  /** '' : no QR code on the report */
  qr: string;
  verifyUrl: string;
}

export const fmtDate = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/** The sentence of a finding split around the error, and the correction in the report language. */
export function rowParts(f: Finding, lang: ReportLang = 'en') {
  const loc = f.location;
  const s = loc?.sentence ?? f.problem;
  const a = loc ? loc.sentenceStart : 0;
  const len = f.problem.replace(/\s+/g, ' ').length || 1;
  const en = LANGS[lang].app;
  const fix = f.suggestions[0] === undefined ? '' : suggestionText(f.problem, f.suggestions[0], { remove: en.remove, removeSpace: en.removeSpace, space: en.space });
  return { before: s.slice(0, a), error: s.slice(a, a + len) || ' ', after: s.slice(a + len), fix };
}

const V = '#311B42', LIME = '#E4F23A', BORDER = '#BBBBBB', SOFT = '#F4F1F7';
const exact = { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const;
const cell = { border: `1px solid ${BORDER}`, padding: '5px 8px', verticalAlign: 'top' } as const;
const head = { ...cell, background: V, color: '#fff', fontWeight: 700, textAlign: 'start', ...exact } as const;

function Section({ n, title }: { n: number; title: string }) {
  return (
    <Box sx={{ mt: 3, mb: 1.2, pb: 0.5, borderBottom: `2px solid ${LIME}`, color: V, fontWeight: 700, fontSize: 15, ...exact }}>{n}. {title}</Box>
  );
}

/** The letterhead at the top of the academic report (also shown, live, while it is being edited). */
export function LetterheadBlock({ lh, lang, reference, date, unit }:
  { lh: Letterhead & { logoSrc: string }; lang: ReportLang; reference: string; date: string; unit?: string }) {
  const T = ACADEMIC[lang];
  return (
    <Box dir={lang === 'ar' ? 'rtl' : 'ltr'} sx={{ display: 'grid', gridTemplateColumns: '90px 1fr 165px', alignItems: 'center', gap: 2, pb: 1.5,
      borderBottom: `1.5px solid ${V}`, bgcolor: '#fff', color: '#000', fontFamily: 'Arial, Tajawal, Tahoma, sans-serif', ...exact }}>
      {lh.logoSrc ? <Box component="img" src={lh.logoSrc} alt="" sx={{ width: 86, height: 86, objectFit: 'contain' }} /> : <Box />}
      <Box sx={{ textAlign: 'center' }}>
        {letterheadNames(lh, lang).map((n, i) => (
          <Box key={i} dir="auto" sx={{ fontSize: i ? 22 : 26, fontWeight: 700, color: V, fontFamily: 'Arial, Tajawal, sans-serif' }} data-testid="letterhead-name">{n}</Box>))}
        {unit && <Box sx={{ fontSize: 12, color: '#555' }}>{T.unit}: {unit}</Box>}
      </Box>
      <Box sx={{ fontSize: 11, color: '#555', lineHeight: 1.5, whiteSpace: 'nowrap' }}>
        <div data-testid="lh-ref">{T.reportNo}: <b style={{ color: '#000' }} dir="ltr">{reference}</b></div>
        <div data-testid="lh-date">{T.date}: <b style={{ color: '#000' }}>{date}</b></div>
      </Box>
    </Box>
  );
}

export default function AcademicReport({ d }: { d: AcademicData }) {
  const total = d.counts.critical + d.counts.major + d.counts.minor + d.counts.neutral;
  const lh = d.letterhead;
  const T = ACADEMIC[d.lang];
  const rtl = d.lang === 'ar';
  // without any information the numbering starts at the summary
  const hasInfo = !!(d.showLevel || d.info.title || d.info.description || d.info.authors || d.info.department || d.info.submission);
  const off = hasInfo ? 0 : 1;
  const footer = `@media print { @page { size: A4; margin: 14mm 16mm 16mm; @bottom-center { content: "${T.footer}  |  ${T.page} " counter(page) " ${T.of} " counter(pages); font: 8pt Arial, Tajawal, Tahoma, sans-serif; color: #999; } } }`;
  return (
    <>
    {/* the template's footer on every printed page (only while this report is on screen) */}
    <style>{footer}</style>
    <Box className="report-page academic-report" dir={rtl ? 'rtl' : 'ltr'} data-testid="report" lang={d.lang}
      sx={{
        bgcolor: '#fff', color: '#000', fontFamily: 'Arial, Tajawal, Tahoma, sans-serif', fontSize: 12.5, lineHeight: 1.45,
        p: { xs: 2, sm: 5 }, borderRadius: 3, border: '1px solid #e5e0ea', boxShadow: '0 24px 60px -30px rgba(49,27,66,.4)',
        '& table': { width: '100%', borderCollapse: 'collapse', fontSize: 12 },
      }}>
      <LetterheadBlock lh={lh} lang={d.lang} reference={d.reference} date={fmtDate(d.date)} unit={lh.unit || d.info.department} />

      <Box sx={{ textAlign: 'center', mt: 2 }}>
        <Box sx={{ fontSize: 22, fontWeight: 700, color: V }}>{T.title}</Box>
      </Box>

      {hasInfo && <Section n={1} title={T.sec.info} />}
      {hasInfo && <table>
        <tbody>
          {([[T.info.title, d.info.title], [T.info.description, d.info.description], [T.info.authors, d.info.authors],
            [T.info.department, d.info.department], [T.info.submission, d.info.submission], [T.editingLevel, d.showLevel ? T.levels[d.depth - 1] : '']] as [string, string][]).filter(([, v]) => v.trim()).map(([k, v]) => (
            <tr key={k}>
              <td style={{ ...cell, width: '30%', fontWeight: 700, background: SOFT, ...exact }}>{k}</td>
              <td style={{ ...cell, textAlign: rtl ? 'right' : 'left' }} dir="auto" data-testid="info-value">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>}

      <Section n={2 - off} title={T.sec.summary} />
      <table data-testid="summary-table">
        <thead><tr><th style={{ ...head, width: '22%' }}>{T.sevLevel}</th><th style={head}>{T.definition}</th><th style={{ ...head, width: '18%', textAlign: 'center' }}>{T.count}</th></tr></thead>
        <tbody>
          {SEVERITY_ORDER.map((k) => { const [name, def] = T.severity[k]; return (
            <tr key={k}><td style={{ ...cell, fontWeight: 700 }}>{name}</td><td style={cell}>{def}</td><td style={{ ...cell, textAlign: 'center' }}>{d.counts[k]}</td></tr>
          ); })}
          <tr><td colSpan={2} style={{ ...cell, fontWeight: 700, background: SOFT, ...exact }}>{T.total}</td><td style={{ ...cell, textAlign: 'center', fontWeight: 700, background: SOFT, ...exact }}>{total}</td></tr>
        </tbody>
      </table>

      <Section n={3 - off} title={T.sec.details} />
      {/* fixed layout: the table always fits the page width (no sideways scrolling), long sentences wrap */}
      <Box>
        <table style={{ tableLayout: 'fixed', width: '100%', wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
          <thead><tr>
            <th style={{ ...head, width: '6%', textAlign: 'center' }}>#</th><th style={{ ...head, width: '8%', textAlign: 'center' }}>{T.col.page}</th>
            <th style={{ ...head, width: '8%', textAlign: 'center' }}>{T.col.line}</th><th style={head}>{T.col.sentence}</th>
            <th style={{ ...head, width: '18%' }}>{T.col.fix}</th><th style={{ ...head, width: '20%' }}>{T.col.reason}</th><th style={{ ...head, width: '10%', textAlign: 'center' }}>{T.col.level}</th>
          </tr></thead>
          <tbody>
            {d.rows.map((f, i) => {
              const r = rowParts(f, d.lang);
              return (
                <tr key={f.id} className="avoid-break">
                  <td style={{ ...cell, textAlign: 'center' }}>{i + 1}</td>
                  <td style={{ ...cell, textAlign: 'center' }}>{f.location?.page ?? ''}</td>
                  <td style={{ ...cell, textAlign: 'center' }}>{f.location?.line ?? ''}{f.location?.column ? <div style={{ fontSize: 9, color: '#555' }}>{f.location.column === 1 ? T.col.left : T.col.right}</div> : null}</td>
                  <td style={{ ...cell, textAlign: 'left' }} dir="ltr">{r.before}<mark style={{ background: '#FFFF00', fontWeight: 700, color: '#000', padding: '0 1px', ...exact }}>{r.error}</mark>{r.after}</td>
                  <td style={cell} dir="auto">{r.fix}</td>
                  <td style={{ ...cell, fontSize: 11 }} dir="auto" data-testid="row-reason">{d.reasons[f.id] ?? ''}</td>
                  <td style={{ ...cell, textAlign: 'center' }}>{T.severity[f.severity][0]}</td>
                </tr>
              );
            })}
            {d.rows.length === 0 && <tr><td colSpan={7} style={{ ...cell, textAlign: 'center', color: '#777' }}>{T.noRows}</td></tr>}
          </tbody>
        </table>
      </Box>

      <Section n={4 - off} title={T.sec.recommendation} />
      <Box className="avoid-break">
        {REC_ORDER.map((k) => (
          <Box key={k} sx={{ display: 'flex', gap: 1, alignItems: 'center', lineHeight: 1.8 }}>
            <span style={{ fontSize: 14, width: 16 }}>{d.recommendation === k ? '☒' : '☐'}</span>{T.rec[k]}
          </Box>
        ))}
      </Box>

      <Section n={5 - off} title={T.sec.reviewer} />
      <Box className="avoid-break" sx={{ display: 'grid', gridTemplateColumns: d.qr ? '1.3fr 1fr 0.8fr auto' : '1.3fr 1fr 0.8fr', gap: 2, alignItems: 'start' }}>
        <Box><b>{T.name}</b><Box dir="auto" sx={{ whiteSpace: 'pre-line', mt: 0.5, minHeight: 40 }} style={{ textAlign: rtl ? 'right' : 'left' }} data-testid="reviewer-name">{d.name ?? ''}</Box></Box>
        <Box><b>{T.signature}</b><Box sx={{ mt: 0.5, height: 60 }}>{d.signature && <img src={d.signature} alt="" style={{ maxHeight: 58, maxWidth: '100%' }} />}</Box></Box>
        <Box><b>{T.date}</b><Box sx={{ mt: 0.5 }}>{fmtDate(d.date)}</Box></Box>
        {d.qr && (
          <Box sx={{ textAlign: 'center' }}>
            <img src={d.qr} alt="" style={{ width: 78, height: 78 }} />
            <Box sx={{ fontSize: 9, color: '#777' }}>{T.verify}</Box>
          </Box>
        )}
      </Box>
      <Box className="screen-only" sx={{ mt: 4, pt: 1, borderTop: '1px solid #eee', textAlign: 'center', color: '#999', fontSize: 10.5 }}>
        {T.footer}
      </Box>
    </Box>
    </>
  );
}
