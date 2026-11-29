// tests/speak.test.ts — Лабораторна 4, крок 05. Без мережі: лише відмови до виклику моделі.
import { describe, expect, it } from 'vitest';

import { POST } from '../app/api/speak/route';
import { SpeakError, SpeakRequest } from '../src/speak';

const post = (body: unknown) => POST(new Request('http://localhost/api/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }));

describe('POST /api/speak — відмови', () => {
  it('порожній текст — 400 invalid за схемою SpeakError', async () => {
    const res = await post({ text: '   ' });
    expect(res.status).toBe(400);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(SpeakError.safeParse(await res.json()).success).toBe(true);
  });
  it('зайве поле — 400 (схема strict)', async () => {
    expect((await post({ text: 'привіт', voice: 'x' })).status).toBe(400);
  });
  it('довгий текст не проходить схему запиту', () => {
    expect(SpeakRequest.safeParse({ text: 'a'.repeat(1001) }).success).toBe(false);
  });
});
