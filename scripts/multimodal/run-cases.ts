/**
 * Прогін еталонного набору кроку 05 (Лабораторна 4) проти ЗАДЕПЛОЄНОГО застосунку по HTTP. Ключі не потрібні — їх має
 * сервер. Ходить у мережу:
 *
 *   npx tsx scripts/multimodal/run-cases.ts --base https://ai-lab1-sage.vercel.app --k 3 [--only mm-01,mm-05]
 *
 * Кожен випадок — k спроб (pass^k: випадок пройдено, лише якщо пройшли ВСІ k); текстова база — один виклик того самого
 * питання без файлу для випадків із прогнозом токенів. Перевірки детерміновані; рядки — у docs/lab4/traces/multimodal-runs.jsonl.
 */
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { performance } from 'node:perf_hooks';

import { z } from 'zod';

export const caseSchema = z
  .object({
    id: z.string(),
    file: z.string(),
    mediaType: z.string(),
    ask: z.string(),
    expect: z.object({
      kind: z.enum(['answer', 'unknown', 'rejected', 'roundtrip']),
      must_contain: z.string().optional(),
      page: z.number().int().optional(),
      tokens_predicted: z.number().int().optional(),
      reason: z.string().optional(),
      status: z.number().int().optional(),
      min_overlap: z.number().optional(),
    }),
    why: z.string(),
  })
  .strict();
export type Case = z.infer<typeof caseSchema>;

const FIXTURES = 'docs/lab4/fixtures';
const LOG = 'docs/lab4/traces/multimodal-runs.jsonl';

/** Частка слів оригіналу, що є в транскрипції (без регістру й розділових знаків). */
export function overlap(original: string, heard: string): number {
  const words = (s: string) => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const want = words(original);
  const got = new Set(words(heard));
  return want.length === 0 ? 0 : want.filter((w) => got.has(w)).length / want.length;
}

export type Attempt = { status: number; ms: number; pass: boolean; note: string; body: unknown };

/** Детермінована перевірка однієї спроби — без моделі. */
export function judge(c: Case, status: number, body: unknown): { pass: boolean; note: string } {
  const b = (body ?? {}) as { ok?: boolean; reason?: string; answer?: string; page?: number | null; unknown?: boolean };
  const e = c.expect;
  if (e.kind === 'rejected') {
    const ours = b.ok === false && b.reason === e.reason && status === e.status;
    const platform = e.reason === 'size' && status === 413 && b.ok === undefined; // 413 Vercel до нашого коду, тіло не наше
    return { pass: ours || platform, note: ours ? `наша відмова ${status} ${b.reason}` : platform ? '413 платформи (FUNCTION_PAYLOAD_TOO_LARGE), наш код не виконувався' : `очікувано ${e.status} ${e.reason}, отримано ${status} ${b.reason ?? '—'}` };
  }
  if (status !== 200 || b.ok !== true) return { pass: false, note: `HTTP ${status} ${b.reason ?? ''}` };
  if (e.kind === 'unknown') return { pass: b.unknown === true, note: b.unknown === true ? '«не знаю», як і очікувалося' : `ВГАДАЛА: ${String(b.answer).slice(0, 80)}` };
  const contains = e.must_contain === undefined || String(b.answer).toLowerCase().includes(e.must_contain.toLowerCase());
  const pageOk = e.page === undefined || b.page === e.page;
  const notUnknown = b.unknown !== true;
  return { pass: contains && pageOk && notUnknown, note: [contains ? '' : `немає «${e.must_contain}»`, pageOk ? '' : `сторінка ${b.page ?? '—'} замість ${e.page}`, notUnknown ? '' : 'відмовилась'].filter(Boolean).join('; ') || 'ok' };
}

async function askFile(base: string, c: Case, withFile: boolean): Promise<{ status: number; ms: number; body: unknown }> {
  const form = new FormData();
  form.set('question', c.ask);
  if (withFile) {
    const bytes = readFileSync(join(FIXTURES, c.file));
    form.set('file', new File([bytes], c.file, { type: c.mediaType }));
    form.set('mediaType', c.mediaType);
  }
  const t0 = performance.now();
  const res = await fetch(`${base}/api/multimodal`, { method: 'POST', body: form });
  const text = await res.text();
  let body: unknown = text.slice(0, 200);
  try {
    body = JSON.parse(text);
  } catch {
    /* 413 платформи віддає не JSON */
  }
  return { status: res.status, ms: Math.round(performance.now() - t0), body };
}

async function roundtrip(base: string, c: Case): Promise<{ status: number; ms: number; body: unknown }> {
  const t0 = performance.now();
  const s = await fetch(`${base}/api/speak`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: c.ask }) });
  if (!s.ok) return { status: s.status, ms: Math.round(performance.now() - t0), body: await s.json().catch(() => null) };
  const audio = new Uint8Array(await s.arrayBuffer());
  const type = s.headers.get('content-type') ?? 'audio/wav';
  const form = new FormData();
  form.set('audio', new File([audio], `speech.${s.headers.get('x-audio-format') ?? 'wav'}`, { type }));
  const t = await fetch(`${base}/api/transcribe`, { method: 'POST', body: form });
  const body = (await t.json().catch(() => null)) as { ok?: boolean; text?: string } | null;
  return { status: t.status, ms: Math.round(performance.now() - t0), body: { ...body, audioBytes: audio.byteLength, audioType: type, audioFormat: s.headers.get('x-audio-format') } };
}

async function main(): Promise<void> {
  const arg = (n: string) => (process.argv.includes(`--${n}`) ? process.argv[process.argv.indexOf(`--${n}`) + 1] : undefined);
  const base = (arg('base') ?? 'https://ai-lab1-sage.vercel.app').replace(/\/+$/, '');
  const k = Number(arg('k') ?? 3);
  const only = arg('only')?.split(',');
  const cases = readFileSync('docs/lab4/multimodal-cases.jsonl', 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '').map((l) => caseSchema.parse(JSON.parse(l))).filter((c) => only === undefined || only.includes(c.id));
  const at = new Date().toISOString();
  mkdirSync('docs/lab4/traces', { recursive: true });
  console.log(`База: ${base} · k = ${k} · випадків: ${cases.length}\n`);
  console.log('| id | очікувано | пройдено (усі k) | спроби | прогноз | повідомлено (медіана) | база | різниця | затримка медіана / найгірша |\n|---|---|---|---|---|---|---|---|---|');
  for (const c of cases) {
    const attempts: Attempt[] = [];
    // Відмови до моделі детерміновані — їх достатньо однієї спроби; модельні випадки й round-trip — k спроб.
    const tries = c.expect.kind === 'rejected' ? 1 : k;
    for (let i = 0; i < tries; i++) {
      const r = c.expect.kind === 'roundtrip' ? await roundtrip(base, c) : await askFile(base, c, true);
      let { pass, note } = c.expect.kind === 'roundtrip' ? { pass: false, note: '' } : judge(c, r.status, r.body);
      if (c.expect.kind === 'roundtrip') {
        const heard = String((r.body as { text?: string })?.text ?? '');
        const ov = overlap(c.ask, heard);
        pass = r.status === 200 && ov >= (c.expect.min_overlap ?? 0.8);
        note = `збіг слів ${(ov * 100).toFixed(0)}%: «${heard.slice(0, 120)}»`;
      }
      attempts.push({ status: r.status, ms: r.ms, pass, note, body: r.body });
    }
    let baseTokens: number | null = null;
    if (c.expect.tokens_predicted !== undefined) {
      const b = await askFile(base, c, false);
      baseTokens = ((b.body as { usage?: { inputTokens?: number | null } })?.usage?.inputTokens ?? null) as number | null;
      attempts.push({ status: b.status, ms: b.ms, pass: true, note: 'текстова база', body: b.body });
    }
    const real = attempts.filter((a) => a.note !== 'текстова база');
    const reported = real.map((a) => (a.body as { usage?: { inputTokens?: number | null } })?.usage?.inputTokens).filter((x): x is number => typeof x === 'number').sort((a, b) => a - b);
    const repMed = reported.length === 0 ? null : reported[Math.floor(reported.length / 2)]!;
    const ms = real.map((a) => a.ms).sort((a, b) => a - b);
    const passed = real.every((a) => a.pass);
    const row = { at, base, id: c.id, k: tries, expect: c.expect, passed, attempts: real.map(({ body, ...a }) => ({ ...a, body: summarize(body) })), predicted: c.expect.tokens_predicted ?? null, reportedMedian: repMed, baseTokens, diff: repMed !== null && baseTokens !== null ? repMed - baseTokens : null, msMedian: ms[Math.floor(ms.length / 2)]!, msWorst: ms.at(-1)! };
    appendFileSync(LOG, `${JSON.stringify(row)}\n`);
    const fmt = (x: number | null) => (x === null ? 'не повідомлено' : String(x));
    console.log(`| ${c.id} | ${c.expect.kind}${c.expect.reason ? ` ${c.expect.reason}` : ''} | ${passed ? 'так' : 'НІ'} | ${real.map((a) => (a.pass ? '✓' : '✗')).join('')} ${real.find((a) => !a.pass)?.note ?? real[0]!.note} | ${c.expect.tokens_predicted ?? '—'} | ${c.expect.tokens_predicted === undefined ? '—' : fmt(repMed)} | ${c.expect.tokens_predicted === undefined ? '—' : fmt(baseTokens)} | ${row.diff ?? '—'} | ${(row.msMedian / 1000).toFixed(1)} / ${(row.msWorst / 1000).toFixed(1)} с |`);
  }
}

/** У журнал — лише корисні поля відповіді, без зайвого. */
function summarize(body: unknown): unknown {
  if (body === null || typeof body !== 'object') return body;
  const b = body as Record<string, unknown>;
  const keep = ['ok', 'reason', 'detail', 'traceId', 'taskId', 'answer', 'page', 'unknown', 'usage', 'predictedTokens', 'model', 'ms', 'text', 'language', 'seconds', 'audioBytes', 'audioType', 'audioFormat'];
  return Object.fromEntries(Object.entries(b).filter(([key]) => keep.includes(key)));
}

if (process.argv[1]?.endsWith('run-cases.ts')) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
