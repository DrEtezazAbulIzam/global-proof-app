// Print the extracted text of a PDF. Usage: npx tsx test/text.ts file.pdf
import { loadPdf } from './helpers.js';
const d = await loadPdf(process.argv[2]); console.log(d.text);
