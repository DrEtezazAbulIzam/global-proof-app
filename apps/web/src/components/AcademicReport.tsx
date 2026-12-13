/**
 * The academic proofreading report (default template, after the University of Aleppo model):
 * letterhead, document information, summary by severity, a representative sample of errors,
 * the final recommendation and the reviewer. Always in English, printed on white A4.
 */
import { Box } from '@mui/material';
import type { Finding, Severity } from '@tadqeeq/core';
import { LANGS } from '@tadqeeq/i18n';
import type { Letterhead } from '../api';
import { suggestionText } from './ErrorMark';

export type Recommendation = 'accepted' | 'minor' | 'major';

export interface AcademicData {
  reference: string;
  date: Date;
  letterhead: Letterhead & { logoSrc: string };
  info: { title: string; description: string; authors: string; department: string; submission: string };
  counts: Record<Severity, number>;
  rows: Finding[];
  recommendation: Recommendation;
  /** null: not shown on the report */
  name: string | null;
  signature: string | null;
  qr: string;
  verifyUrl: string;
}

export const SEVERITIES: [Severity, string, string][] = [
  ['critical', 'Critical', 'Changes the meaning or misleads the reader'],
  ['major', 'Major', 'Hinders reading; meaning still recoverable'],
  ['minor', 'Minor', 'Objective error; no effect on understanding'],
  ['neutral', 'Neutral', 'Preference or note; not counted as an error'],
];
export const RECOMMENDATIONS: [Recommendation, string][] = [
  ['accepted', 'Accepted as submitted'],
  ['minor', 'Minor language revision required'],
  ['major', 'Major language revision required'],
];
export const STANDARDS_LINE = 'Review standards: Editors Canada PES (scope) · MQM, adapted (error types and severity levels)';
export const SAMPLE_NOTE = 'Errors listed below are a representative sample selected across the entire document.';
export const fmtDate = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

/** The sentence of a finding split around the error, and the correction in English words. */
export function rowParts(f: Finding) {
  const loc = f.location;
  const s = loc?.sentence ?? f.problem;
  const a = loc ? loc.sentenceStart : 0;
  const len = f.problem.replace(/\s+/g, ' ').length || 1;
  const en = LANGS.en.app;
  const fix = f.suggestions[0] === undefined ? '' : suggestionText(f.problem, f.suggestions[0], { remove: en.remove, removeSpace: en.removeSpace, space: en.space });
  return { before: s.slice(0, a), error: s.slice(a, a + len) || ' ', after: s.slice(a + len), fix };
}

const V = '#311B42', LIME = '#E4F23A', BORDER = '#BBBBBB', SOFT = '#F4F1F7';
const exact = { printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const;
const cell = { border: `1px solid ${BORDER}`, padding: '5px 8px', verticalAlign: 'top' } as const;
const head = { ...cell, background: V, color: '#fff', fontWeight: 700, textAlign: 'left', ...exact } as const;

function Section({ n, title }: { n: number; title: string }) {
  return (
    <Box sx={{ mt: 3, mb: 1.2, pb: 0.5, borderBottom: `2px solid ${LIME}`, color: V, fontWeight: 700, fontSize: 15, ...exact }}>{n}. {title}</Box>
  );
}

export default function AcademicReport({ d }: { d: AcademicData }) {
  const total = d.counts.critical + d.counts.major + d.counts.minor + d.counts.neutral;
  const lh = d.letterhead;
  return (
    <>
    {/* the template's footer on every printed page (only while this report is on screen) */}
    <style>{'@media print { @page { size: A4; margin: 14mm 16mm 16mm; @bottom-center { content: "English Proofreading Report  |  Page " counter(page) " of " counter(pages); font: 8pt Arial, Helvetica, sans-serif; color: #999; } } }'}</style>
    <Box className="report-page academic-report" dir="ltr" data-testid="report" lang="en"
      sx={{
        bgcolor: '#fff', color: '#000', fontFamily: 'Arial, Helvetica, "Liberation Sans", sans-serif', fontSize: 12.5, lineHeight: 1.45,
        p: { xs: 2, sm: 5 }, borderRadius: 3, border: '1px solid #e5e0ea', boxShadow: '0 24px 60px -30px rgba(49,27,66,.4)',
        '& table': { width: '100%', borderCollapse: 'collapse', fontSize: 12 },
      }}>
      {/* letterhead */}
      <Box sx={{ display: 'grid', gridTemplateColumns: '90px 1fr 165px', alignItems: 'center', gap: 2, pb: 1.5, borderBottom: `1.5px solid ${V}`, ...exact }}>
        <Box component="img" src={lh.logoSrc} alt="" sx={{ width: 86, height: 86, objectFit: 'contain' }} />
        <Box sx={{ textAlign: 'center' }}>
          {lh.name && <Box sx={{ fontSize: 20, fontWeight: 700, color: V }}>{lh.name}</Box>}
          {lh.name2 && <Box dir="auto" sx={{ fontSize: 17, fontWeight: 700, color: V, fontFamily: 'Tajawal, Arial, sans-serif' }}>{lh.name2}</Box>}
          <Box sx={{ fontSize: 12, color: '#555' }}>Faculty / Department: {lh.unit || d.info.department || '........................'}</Box>
        </Box>
        <Box sx={{ fontSize: 11, color: '#555', lineHeight: 1.5, whiteSpace: 'nowrap' }}>
          Report No.:<br /><b style={{ color: '#000' }}>{d.reference}</b><br />Date:<br /><b style={{ color: '#000' }}>{fmtDate(d.date)}</b>
        </Box>
      </Box>

      <Box sx={{ textAlign: 'center', mt: 2 }}>
        <Box sx={{ fontSize: 18, fontWeight: 700, color: V }}>ENGLISH PROOFREADING REPORT</Box>
        <Box sx={{ fontStyle: 'italic', color: '#555' }}>Language review of submitted academic material</Box>
        <Box sx={{ fontStyle: 'italic', color: '#666', fontSize: 11 }}>{STANDARDS_LINE}</Box>
      </Box>

      <Section n={1} title="Document Information" />
      <table>
        <tbody>
          {([['Article title', d.info.title], ['Description', d.info.description], ['Author(s)', d.info.authors],
            ['Faculty / Department', d.info.department], ['Submission date', d.info.submission]] as [string, string][]).map(([k, v]) => (
            <tr key={k}>
              <td style={{ ...cell, width: '30%', fontWeight: 700, background: SOFT, ...exact }}>{k}</td>
              <td style={cell}>{v || <span style={{ color: '#999' }}>........................................</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Section n={2} title="Summary of Errors" />
      <table data-testid="summary-table">
        <thead><tr><th style={{ ...head, width: '22%' }}>Severity level</th><th style={head}>Definition (adapted from MQM)</th><th style={{ ...head, width: '18%', textAlign: 'center' }}>No. of errors</th></tr></thead>
        <tbody>
          {SEVERITIES.map(([k, name, def]) => (
            <tr key={k}><td style={{ ...cell, fontWeight: 700 }}>{name}</td><td style={cell}>{def}</td><td style={{ ...cell, textAlign: 'center' }}>{d.counts[k]}</td></tr>
          ))}
          <tr><td colSpan={2} style={{ ...cell, fontWeight: 700, background: SOFT, ...exact }}>Total</td><td style={{ ...cell, textAlign: 'center', fontWeight: 700, background: SOFT, ...exact }}>{total}</td></tr>
        </tbody>
      </table>

      <Section n={3} title="Error Details" />
      <Box sx={{ fontStyle: 'italic', color: '#555', fontSize: 11.5, mb: 1 }}>{SAMPLE_NOTE}</Box>
      <Box sx={{ overflowX: 'auto' }} data-scroll-x>
        <table style={{ minWidth: 560 }}>
          <thead><tr>
            <th style={{ ...head, width: 28, textAlign: 'center' }}>#</th><th style={{ ...head, width: 42, textAlign: 'center' }}>Page</th>
            <th style={{ ...head, width: 38, textAlign: 'center' }}>Line</th><th style={head}>Sentence (error highlighted)</th>
            <th style={{ ...head, width: '22%' }}>Suggested correction</th><th style={{ ...head, width: 62, textAlign: 'center' }}>Level</th>
          </tr></thead>
          <tbody>
            {d.rows.map((f, i) => {
              const r = rowParts(f);
              return (
                <tr key={f.id} className="avoid-break">
                  <td style={{ ...cell, textAlign: 'center' }}>{i + 1}</td>
                  <td style={{ ...cell, textAlign: 'center' }}>{f.location?.page ?? ''}</td>
                  <td style={{ ...cell, textAlign: 'center' }}>{f.location?.line ?? ''}</td>
                  <td style={cell}>{r.before}<mark style={{ background: '#FFFF00', fontWeight: 700, color: '#000', padding: '0 1px', ...exact }}>{r.error}</mark>{r.after}</td>
                  <td style={cell}>{r.fix}</td>
                  <td style={{ ...cell, textAlign: 'center' }}>{SEVERITIES.find(([k]) => k === f.severity)?.[1]}</td>
                </tr>
              );
            })}
            {d.rows.length === 0 && <tr><td colSpan={6} style={{ ...cell, textAlign: 'center', color: '#777' }}>No errors selected for the report.</td></tr>}
          </tbody>
        </table>
      </Box>

      <Section n={4} title="Final Recommendation" />
      <Box className="avoid-break">
        {RECOMMENDATIONS.map(([k, label]) => (
          <Box key={k} sx={{ display: 'flex', gap: 1, alignItems: 'center', lineHeight: 1.8 }}>
            <span style={{ fontSize: 14, width: 16 }}>{d.recommendation === k ? '☒' : '☐'}</span>{label}
          </Box>
        ))}
      </Box>

      <Section n={5} title="Reviewer" />
      <Box className="avoid-break" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', sm: '1.3fr 1fr 0.8fr auto' }, gap: 2, alignItems: 'start' }}>
        <Box><b>Name</b><Box sx={{ whiteSpace: 'pre-line', mt: 0.5, minHeight: 40 }}>{d.name ?? ''}</Box></Box>
        <Box><b>Signature</b><Box sx={{ mt: 0.5, height: 60 }}>{d.signature && <img src={d.signature} alt="" style={{ maxHeight: 58, maxWidth: 170 }} />}</Box></Box>
        <Box><b>Date</b><Box sx={{ mt: 0.5 }}>{fmtDate(d.date)}</Box></Box>
        {d.qr && (
          <Box sx={{ textAlign: 'center', gridColumn: { xs: '1 / -1', sm: 'auto' } }}>
            <img src={d.qr} alt="" style={{ width: 78, height: 78 }} />
            <Box sx={{ fontSize: 9, color: '#777' }}>Verify this report</Box>
          </Box>
        )}
      </Box>
      <Box className="screen-only" sx={{ mt: 4, pt: 1, borderTop: '1px solid #eee', textAlign: 'center', color: '#999', fontSize: 10.5 }}>
        English Proofreading Report
      </Box>
    </Box>
    </>
  );
}
