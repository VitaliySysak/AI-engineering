import { z } from 'zod';

/** Контракт відповіді POST /api/transcribe (Лабораторна 4, крок 05). */
export const TranscribeResponse = z.discriminatedUnion('ok', [
  z
    .object({
      ok: z.literal(true),
      text: z.string(),
      language: z.string().nullable(),
      seconds: z.number().nullable(),
      model: z.string(),
      ms: z.number().int().min(0),
      traceId: z.string(),
    })
    .strict(),
  z.object({ ok: z.literal(false), reason: z.enum(['missing', 'size', 'mediaType', 'quota', 'model', 'disabled', 'budget']), message: z.string() }).strict(),
]);

export type TranscribeResponse = z.infer<typeof TranscribeResponse>;
