import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadPdf, LAB } from './helpers.js';
import { locate } from '../src/check.js';

const PDF = `${LAB}/testset/generated/medical_errors.pdf`;

describe.skipIf(!existsSync(PDF))('PDF extraction', () => {
  it('drops running headers and page numbers, keeps paragraphs, joins across pages', async () => {
    const d = await loadPdf(PDF);
    expect(d.pages).toBe(2);
    expect(d.text.startsWith('Simulation-Based Training in Laparoscopic Surgery\n\n')).toBe(true);
    expect(d.text).not.toContain('Global-Proof test set');
    expect(d.text.split('\n\n')).toHaveLength(8);
    expect(d.text).toMatch(/progression\s+should depend|should depend/);
  });
  it('locates text on the right page and line with a rectangle', async () => {
    const d = await loadPdf(PDF);
    const i = d.text.indexOf('recovver');
    const loc = locate(d, i, i + 8);
    expect(loc.page).toBe(1);
    expect(loc.line).toBe(4); // title = line 1 (checked against the rendered page)
    expect(loc.rects).toHaveLength(1);
    expect(loc.sentence.startsWith('Patients usually recovver faster')).toBe(true);
  });
});
