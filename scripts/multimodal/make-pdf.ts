/**
 * Власні PDF еталонного набору кроку 05 без залежностей: мінімальний PDF 1.4 з Helvetica (лише ASCII).
 *
 *   npx tsx scripts/multimodal/make-pdf.ts
 *
 * spec-3p.pdf — три сторінки, відповідь «який таймаут» лише на третій (випадок «не та сторінка»);
 * scan-6mb.pdf — валідний PDF з наповнювачем понад 6 MB (випадок «завеликий файл»; понад 4,5 MB тіла функції Vercel).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function makePdf(pages: string[][], filler = 0): Buffer {
  const objs: string[] = [];
  const pageIds = pages.map((_, i) => 4 + i * 2);
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  pages.forEach((lines, i) => {
    const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
    const body = `BT /F1 14 Tf 72 760 Td 20 TL ${lines.map((l) => `(${esc(l)}) Tj T*`).join(' ')} ET`;
    objs[4 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`;
    objs[5 + i * 2] = `<< /Length ${body.length} >>\nstream\n${body}\nendstream`;
  });
  if (filler > 0) {
    // Наповнювач — окремий непосилальний потік; читачі PDF його ігнорують, розмір файлу — реальний.
    const pad = 'x'.repeat(filler);
    objs.push(`<< /Length ${pad.length} >>\nstream\n${pad}\nendstream`);
  }
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let id = 1; id < objs.length; id++) {
    offsets[id] = Buffer.byteLength(out, 'latin1');
    out += `${id} 0 obj\n${objs[id]}\nendobj\n`;
  }
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n${offsets.slice(1).map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

const SPEC = [
  ['Lab Service Specification v1 (fictional)', '', 'Page 1. Requirements', 'Node.js version: 22.12 or newer', 'Package manager: npm'],
  ['Page 2. Installation', '', 'Run npm ci, then npm run build.', 'The service listens on port 8080.'],
  ['Page 3. Configuration', '', 'Default request timeout: 30 seconds.', 'Maximum retries: 0 on the free tier.'],
];

if (process.argv[1]?.endsWith('make-pdf.ts')) {
  const out = process.argv[2] ?? 'docs/lab4/fixtures';
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'spec-3p.pdf'), makePdf(SPEC));
  writeFileSync(join(out, 'scan-6mb.pdf'), makePdf([['Large scan placeholder', 'Section 2: nothing important here.']], 6_200_000));
  console.log('spec-3p.pdf, scan-6mb.pdf');
}
