import { z } from 'zod';

/** Тіло запиту POST /api/speak (Лабораторна 4, крок 05). */
export const SpeakRequest = z.object({ text: z.string().trim().min(1).max(1000) }).strict();

/**
 * Відповідь POST /api/speak: успіх — сирі байти аудіо (content-type audio/*, заголовок x-audio-format);
 * відмова — JSON за цією схемою.
 */
export const SpeakError = z
  .object({ ok: z.literal(false), reason: z.enum(['invalid', 'quota', 'model', 'disabled', 'budget']), message: z.string() })
  .strict();

export type SpeakRequest = z.infer<typeof SpeakRequest>;
export type SpeakError = z.infer<typeof SpeakError>;
