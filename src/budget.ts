/**
 * Стеля витрат на рівні застосунку (Лабораторна 4, крок 06): перевірка ПЕРЕД викликом моделі, облік totalUsage — ПІСЛЯ.
 * Межу задає flags.json (змінюється без деплою), облік — лічильник на добу (UTC).
 *
 * ЧЕСНЕ ОБМЕЖЕННЯ: лічильник живе в памʼяті інстанса функції. На Vercel інстансів може бути багато, і холодний старт його
 * обнуляє — тобто це стеля «на інстанс», а не глобальна. Справжньою жорсткою стелею лишається квота безкоштовного рівня
 * Gemini (429). Глобальний лічильник потребує сховища із записом (Upstash / Vercel KV) — у межах кроку не підключено
 * (docs/lab4/hardening.md).
 */

export type Ledger = { day: string; tokens: number; audioCalls: number };

const g = globalThis as typeof globalThis & { __lab4Ledger?: Ledger | undefined };
const today = () => new Date().toISOString().slice(0, 10);

export function ledger(): Ledger {
  if (g.__lab4Ledger === undefined || g.__lab4Ledger.day !== today()) g.__lab4Ledger = { day: today(), tokens: 0, audioCalls: 0 };
  return g.__lab4Ledger;
}

export type BudgetCheck = { ok: true } | { ok: false; detail: string };

export function canSpendTokens(ceiling: number): BudgetCheck {
  const l = ledger();
  return l.tokens < ceiling ? { ok: true } : { ok: false, detail: `витрачено ${l.tokens} токенів із ${ceiling} на ${l.day} (інстанс)` };
}

export function canCallAudio(ceiling: number): BudgetCheck {
  const l = ledger();
  return l.audioCalls < ceiling ? { ok: true } : { ok: false, detail: `викликів мовлення/транскрипції ${l.audioCalls} із ${ceiling} на ${l.day} (інстанс)` };
}

/** Облік після виклику: не повідомлені провайдером токени рахуються як 0 і окремо позначаються в журналі маршруту. */
export function spendTokens(input: number | null, output: number | null): Ledger {
  const l = ledger();
  l.tokens += (input ?? 0) + (output ?? 0);
  return l;
}

export function spendAudioCall(): Ledger {
  const l = ledger();
  l.audioCalls += 1;
  return l;
}

/** Лише для тестів. */
export function resetLedger(): void {
  g.__lab4Ledger = undefined;
}
