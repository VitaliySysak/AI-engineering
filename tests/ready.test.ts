// tests/ready.test.ts — Лабораторна 4, крок 06. Без мережі: сховище прапорців підроблено через fetch.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { GET } from '../app/api/ready/route';
import { resetLedger, spendTokens } from '../src/budget';
import { ReadyResponse } from '../src/ready';

const flags = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
const ok = { enabled: true, dailyTokenCeiling: 1000, dailyAudioCalls: 10 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetLedger();
});

describe('GET /api/ready', () => {
  it('усе на місці — 200 і ready за схемою, модель не викликається', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-not-a-key');
    flags(ok);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('application/json');
    expect(ReadyResponse.parse(await res.json())).toMatchObject({ ready: true });
    expect(fetch).toHaveBeenCalledTimes(1); // лише сховище прапорців
  });
  it('вимикач опущено — 503, enabled: false', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-not-a-key');
    flags({ ...ok, enabled: false });
    const res = await GET();
    expect(res.status).toBe(503);
    expect(ReadyResponse.parse(await res.json()).checks.enabled).toBe(false);
  });
  it('сховище недосяжне — 503 (падаємо закрито)', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-not-a-key');
    flags({}, 500);
    expect(ReadyResponse.parse(await (await GET()).json())).toMatchObject({ ready: false, checks: { flagsReachable: false } });
  });
  it('стелю токенів вичерпано — 503, tokenBudget: false', async () => {
    vi.stubEnv('GEMINI_API_KEY', 'test-not-a-key');
    flags(ok);
    spendTokens(900, 200);
    expect(ReadyResponse.parse(await (await GET()).json()).checks.tokenBudget).toBe(false);
  });
});
