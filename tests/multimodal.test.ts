// tests/multimodal.test.ts — Лабораторна 4, крок 05. Без мережі: лише шляхи, що відмовляють ДО виклику моделі.
import { describe, expect, it } from 'vitest';

import { POST } from '../app/api/multimodal/route';
import { MultimodalResponse } from '../src/multimodal';
import { checkUpload, MAX_BYTES, sniff } from '../src/multimodal/limits';
import { imageTokens, jpegSize, pdfPageCount, pdfTokens, pngSize, predictTokens } from '../src/multimodal/predict';
import { parsePage, saysUnknown } from '../src/multimodal/ask';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 1, 64, 0, 0, 0, 200]);
const PDF = new TextEncoder().encode('%PDF-1.4\n1 0 obj << /Type /Pages >> endobj\n2 0 obj << /Type /Page >> endobj\n3 0 obj << /Type /Page >> endobj\n');
const TIFF = new Uint8Array([0x49, 0x49, 0x2a, 0x00, 1, 2, 3]);

const post = (file: { bytes: Uint8Array; type: string } | null, question = 'що тут?') => {
  const form = new FormData();
  if (file !== null) form.set('file', new File([file.bytes as Uint8Array<ArrayBuffer>], 'f', { type: file.type }));
  form.set('question', question);
  return POST(new Request('http://localhost/api/multimodal', { method: 'POST', body: form }));
};

const rejected = async (res: Response) => {
  expect(res.headers.get('content-type')).toContain('application/json');
  const body = MultimodalResponse.parse(await res.json());
  if (body.ok) throw new Error('очікувалась відмова');
  return { status: res.status, ...body };
};

describe('POST /api/multimodal — відмови до моделі', () => {
  it('тип поза білим списком (TIFF) — 415 mediaType', async () => {
    expect(await rejected(await post({ bytes: TIFF, type: 'image/tiff' }))).toMatchObject({ status: 415, reason: 'mediaType' });
  });
  it('заявлений тип не збігається з вмістом (PNG як PDF) — 422 mismatch', async () => {
    expect(await rejected(await post({ bytes: PNG, type: 'application/pdf' }))).toMatchObject({ status: 422, reason: 'mismatch' });
  });
  it('файл понад MAX_BYTES — 413 size із людським повідомленням', async () => {
    const big = new Uint8Array(MAX_BYTES + 1);
    big.set(PNG);
    const r = await rejected(await post({ bytes: big, type: 'image/png' }));
    expect(r).toMatchObject({ status: 413, reason: 'size' });
    expect(r.message).toContain('завеликий');
  });
  it('без питання — 400 missing', async () => {
    expect(await rejected(await post({ bytes: PNG, type: 'image/png' }, ''))).toMatchObject({ status: 400, reason: 'missing' });
  });
  it('схема не пропускає успіх без usage', () => {
    expect(MultimodalResponse.safeParse({ ok: true, answer: 'a', page: null, unknown: false, mediaType: null, predictedTokens: null, model: 'm', ms: 1 }).success).toBe(false);
  });
});

describe('POST /api/multimodal — вимикач і стеля (крок 06), без моделі', () => {
  const PNG_OK = new Uint8Array([...PNG]);
  const stubFlags = async (body: object) => {
    const { vi } = await import('vitest');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body))));
    return vi;
  };
  it('вимикач опущено — 503 disabled, до моделі не доходить', async () => {
    const vi = await stubFlags({ enabled: false, dailyTokenCeiling: 1000, dailyAudioCalls: 10 });
    expect(await rejected(await post({ bytes: PNG_OK, type: 'image/png' }))).toMatchObject({ status: 503, reason: 'disabled' });
    vi.unstubAllGlobals();
  });
  it('стеля 0 токенів — 429 budget', async () => {
    const vi = await stubFlags({ enabled: true, dailyTokenCeiling: 0, dailyAudioCalls: 10 });
    expect(await rejected(await post({ bytes: PNG_OK, type: 'image/png' }))).toMatchObject({ status: 429, reason: 'budget' });
    vi.unstubAllGlobals();
  });
});

describe('межі, сигнатури, прогноз, розбір відповіді', () => {
  it('сигнатури: PNG, PDF, TIFF; невідоме — undefined', () => {
    expect([sniff(PNG), sniff(PDF), sniff(TIFF), sniff(new Uint8Array([1, 2, 3]))]).toEqual(['image/png', 'application/pdf', 'image/tiff', undefined]);
  });
  it('браузерна перевірка без байтів: розмір і тип', () => {
    expect(checkUpload({ size: MAX_BYTES + 1, declared: 'image/png' })).toMatchObject({ ok: false, reason: 'size' });
    expect(checkUpload({ size: 10, declared: 'image/png' })).toEqual({ ok: true, type: 'image/png' });
  });
  it('прогноз: ≤384 px — 258; 1600×1200 — 3×2 плитки = 1548; PDF — 258 на сторінку', () => {
    expect(imageTokens(320, 200)).toBe(258);
    expect(imageTokens(1600, 1200)).toBe(1548);
    expect(pngSize(PNG)).toEqual({ w: 320, h: 200 });
    expect(pdfPageCount(PDF)).toBe(2);
    expect(predictTokens(PDF, 'application/pdf')).toBe(pdfTokens(2));
    expect(jpegSize(new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0, 17, 8, 0, 100, 0, 200, 3, 0, 0, 0, 0, 0, 0, 0, 0]))).toEqual({ w: 200, h: 100 });
  });
  it('номер сторінки з цитати і «не знаю»', () => {
    expect(parsePage('Таймаут 30 с (сторінка 3).')).toBe(3);
    expect(parsePage('see page 2')).toBe(2);
    expect(parsePage('без сторінки')).toBeNull();
    expect(saysUnknown('Не знаю.')).toBe(true);
    expect(saysUnknown('Номер договору: 2026-11/07')).toBe(false);
  });
});

describe('прогін набору: детерміновані перевірки', () => {
  it('набір: ≥ 10 випадків, є «не знаю» на нечитабельному скані й «не та сторінка»', async () => {
    const { readFileSync } = await import('node:fs');
    const { caseSchema } = await import('../scripts/multimodal/run-cases');
    const cases = readFileSync('docs/lab4/multimodal-cases.jsonl', 'utf8').trim().split(/\r?\n/).map((l) => caseSchema.parse(JSON.parse(l)));
    expect(cases.length).toBeGreaterThanOrEqual(10);
    expect(cases.some((c) => c.file.includes('blurred') && c.expect.kind === 'unknown')).toBe(true);
    expect(cases.some((c) => c.expect.page !== undefined && c.expect.page > 1)).toBe(true);
  });
  it('judge: вгадування на нечитабельному — провал; 413 платформи — відмова за розміром; не та сторінка — провал', async () => {
    const { judge, overlap } = await import('../scripts/multimodal/run-cases');
    const base = { id: 'x', file: 'f', mediaType: 'image/png', ask: 'q', why: 'w' };
    expect(judge({ ...base, expect: { kind: 'unknown' } }, 200, { ok: true, unknown: false, answer: '2026-11/07' }).pass).toBe(false);
    expect(judge({ ...base, expect: { kind: 'rejected', reason: 'size', status: 413 } }, 413, 'Request Entity Too Large').pass).toBe(true);
    expect(judge({ ...base, expect: { kind: 'answer', must_contain: '30', page: 3 } }, 200, { ok: true, unknown: false, answer: '30 с (сторінка 1)', page: 1 }).pass).toBe(false);
    expect(overlap('Тридцять секунд, а повторів немає.', 'тридцять секунд а повторів немає')).toBe(1);
  });
});
