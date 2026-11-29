/**
 * Вимикач і стеля витрат без деплою (Лабораторна 4, крок 06). Змінна середовища не годиться: нове значення діє лише після
 * нового деплою. Тому прапорці читаються на КОЖЕН запит із конфігураційного файлу `flags.json` в окремій гілці `flags`
 * курсового репозиторію — зміна прапорця = коміт у цю гілку, Production не передеплоюється.
 * Недосяжне сховище, таймаут або невалідний файл = ВИМКНЕНО (падаємо закрито).
 */
import { z } from 'zod';

export const FLAGS_URL = 'https://raw.githubusercontent.com/VitaliySysak/AI-engineering/flags/flags.json';
const TIMEOUT_MS = 2000;

export const flagsSchema = z
  .object({
    /** Агентна (модельна) функціональність увімкнена. false — явна відмова 503 на всіх модельних маршрутах. */
    enabled: z.boolean(),
    /** Стеля токенів моделі на добу (UTC) для /api/multimodal. */
    dailyTokenCeiling: z.number().int().min(0),
    /** Стеля викликів мовлення й транскрипції на добу (UTC). */
    dailyAudioCalls: z.number().int().min(0),
  })
  .strict();

export type Flags = z.infer<typeof flagsSchema>;
export type FlagsRead = { ok: true; flags: Flags; ms: number } | { ok: false; why: string; ms: number };

export async function readFlags(fetcher: typeof fetch = fetch, url = FLAGS_URL): Promise<FlagsRead> {
  const t0 = Date.now();
  try {
    // ?ts — обхід кешу CDN raw.githubusercontent.com (типово max-age=300), щоб вимикач діяв за секунди, а не хвилини.
    const res = await fetcher(`${url}?ts=${t0}`, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
    if (!res.ok) return { ok: false, why: `сховище прапорців: HTTP ${res.status}`, ms: Date.now() - t0 };
    const parsed = flagsSchema.safeParse(await res.json());
    if (!parsed.success) return { ok: false, why: 'сховище прапорців: файл не за схемою', ms: Date.now() - t0 };
    return { ok: true, flags: parsed.data, ms: Date.now() - t0 };
  } catch (error) {
    return { ok: false, why: `сховище прапорців недосяжне: ${error instanceof Error ? error.name : 'помилка'}`, ms: Date.now() - t0 };
  }
}
