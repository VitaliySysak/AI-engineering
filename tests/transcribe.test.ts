// tests/transcribe.test.ts — Лабораторна 4, крок 05. Без мережі: лише відмови до виклику моделі.
import { describe, expect, it } from 'vitest';

import { POST } from '../app/api/transcribe/route';
import { MAX_BYTES } from '../src/multimodal/limits';
import { TranscribeResponse } from '../src/transcribe';

const post = (file: File | null) => {
  const form = new FormData();
  if (file !== null) form.set('audio', file);
  return POST(new Request('http://localhost/api/transcribe', { method: 'POST', body: form }));
};

const reason = async (res: Response) => {
  expect(res.headers.get('content-type')).toContain('application/json');
  const body = TranscribeResponse.parse(await res.json());
  return { status: res.status, reason: body.ok ? null : body.reason };
};

describe('POST /api/transcribe — відмови', () => {
  it('без аудіо — 400 missing', async () => {
    expect(await reason(await post(null))).toEqual({ status: 400, reason: 'missing' });
  });
  it('не аудіо — 415 mediaType', async () => {
    expect(await reason(await post(new File(['hi'], 'a.txt', { type: 'text/plain' })))).toEqual({ status: 415, reason: 'mediaType' });
  });
  it('понад MAX_BYTES — 413 size', async () => {
    expect(await reason(await post(new File([new Uint8Array(MAX_BYTES + 1)], 'a.wav', { type: 'audio/wav' })))).toEqual({ status: 413, reason: 'size' });
  });
});
