import { z } from 'zod';

/** Токени як повідомив провайдер: null — «не повідомлено», а не 0. */
const Usage = z.object({ inputTokens: z.number().int().nullable(), outputTokens: z.number().int().nullable() }).strict();

/** Контракт відповіді POST /api/multimodal (Лабораторна 4, крок 05). */
export const MultimodalResponse = z.discriminatedUnion('ok', [
  z
    .object({
      ok: z.literal(true),
      answer: z.string(),
      /** Номер сторінки з цитати відповіді (для PDF); null — сторінку не названо. */
      page: z.number().int().min(1).nullable(),
      /** Модель відмовилась відповідати («не знаю») — аварійний вихід, не помилка. */
      unknown: z.boolean(),
      /** Файл, з яким пішов виклик; null — текстова база (той самий промпт без файлу). */
      mediaType: z.string().nullable(),
      usage: Usage,
      /** Прогноз токенів файлу (258 на сторінку / на плитку); null — прогнозу немає. */
      predictedTokens: z.number().int().nullable(),
      model: z.string(),
      ms: z.number().int().min(0),
      /** Корінний спан запиту (крок 06): за ним траса відкривається в Langfuse. */
      traceId: z.string(),
      taskId: z.string(),
    })
    .strict(),
  z
    .object({
      ok: z.literal(false),
      reason: z.enum(['size', 'mediaType', 'mismatch', 'empty', 'missing', 'quota', 'model', 'disabled', 'budget']),
      detail: z.string(),
      /** Те, що людина бачить замість сирої помилки. */
      message: z.string(),
    })
    .strict(),
]);

export type MultimodalResponse = z.infer<typeof MultimodalResponse>;
