/**
 * Спільна охорона модельних маршрутів (Лабораторна 4, крок 06): вимикач і стеля витрат перед викликом моделі,
 * скидання спанів у Langfuse після відповіді. Жодного виклику моделі тут немає.
 */
import { after } from 'next/server';

import { canCallAudio, canSpendTokens } from './budget';
import { readFlags, type Flags } from './flags';
import { langfuseSpanProcessor } from './otel/langfuse';

export type Gate = { ok: true; flags: Flags } | { ok: false; status: 503 | 429; reason: 'disabled' | 'budget'; detail: string; message: string };

export async function gate(kind: 'tokens' | 'audio'): Promise<Gate> {
  const f = await readFlags();
  if (!f.ok) return { ok: false, status: 503, reason: 'disabled', detail: f.why, message: 'Функцію тимчасово вимкнено (сховище прапорців недосяжне).' };
  if (!f.flags.enabled) return { ok: false, status: 503, reason: 'disabled', detail: 'flags.enabled = false', message: 'Функцію тимчасово вимкнено адміністратором.' };
  const b = kind === 'tokens' ? canSpendTokens(f.flags.dailyTokenCeiling) : canCallAudio(f.flags.dailyAudioCalls);
  if (!b.ok) return { ok: false, status: 429, reason: 'budget', detail: b.detail, message: 'Добову стелю витрат вичерпано — спробуйте завтра.' };
  return { ok: true, flags: f.flags };
}

/** Serverless: процес функції завершується з відповіддю, тому спани скидаються явно після неї. Поза запитом (тести) — no-op. */
export function flushTelemetryAfterResponse(): void {
  try {
    after(async () => {
      await langfuseSpanProcessor.forceFlush();
    });
  } catch {
    /* виклик поза контекстом запиту Next.js — нічого скидати */
  }
}
