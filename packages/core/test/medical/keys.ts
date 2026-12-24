/**
 * Step 2: turn a reviewed sheet into an answer key (NAME.key.json beside the PDF) in the format test/bench.ts reads.
 * Rows with verdict 1 become errors; rows marked 0 are left out (so the finding counts as a false alarm).
 *
 * Usage: npx tsx test/medical/keys.ts article.review.csv   → then: npx tsx test/bench.ts /folder/with/pdfs-and-keys
 */
import { readFileSync, writeFileSync } from 'node:fs';

function parseCsv(text: string): string[][] {
  // Excel in some locales saves with ; between cells: read the separator from the header line
  const head = text.slice(0, text.indexOf('\n'));
  const sep = head.includes(';') && !head.includes(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

const sheet = process.argv[2];
const [head, ...rows] = parseCsv(readFileSync(sheet, 'utf8').replace(/^\uFEFF/, ''));
const col = (n: string) => head.indexOf(n);
const meta = JSON.parse(readFileSync(sheet.replace(/\.csv$/, '') + '.meta.json', 'utf8'));
const unreviewed = rows.filter((r) => r[col('n')] !== 'missed' && !/^[01]$/.test(r[col('verdict')]?.trim() ?? ''));
if (unreviewed.length) {
  console.error(`${unreviewed.length} rows have no verdict (1 or 0), e.g. row ${unreviewed[0][col('n')]}`);
  process.exit(1);
}
const errors = rows
  .filter((r) => r[col('verdict')]?.trim() === '1' && !r[col('error')].startsWith('(the error)'))
  .map((r) => ({ left: r[col('left')], erroneous: r[col('error')], right: r[col('right')], correction: r[col('suggestion')],
    type: r[col('type')], level: Number(r[col('level')]) || 1, found: r[col('n')] !== 'missed' }));
const out = sheet.replace(/\.review\.csv$|\.csv$/, '') + '.key.json';
writeFileSync(out, JSON.stringify({ document: meta.document, dialect: meta.dialect, errors }, null, 1));
const found = errors.filter((e) => e.found).length;
console.log(`${errors.length} errors (${found} found by the app, ${errors.length - found} missed), `
  + `${rows.filter((r) => r[col('verdict')]?.trim() === '0').length} false alarms → ${out}`);
