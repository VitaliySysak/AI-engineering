import { z } from 'zod';

/** Контракт GET /api/ready (Лабораторна 4, крок 06): «мені можна давати запит». Модель не викликається. */
export const ReadyResponse = z
  .object({
    ready: z.boolean(),
    checks: z
      .object({
        /** Ключ моделі є у змінних (саме значення не повертається). */
        key: z.boolean(),
        /** Сховище прапорців відповіло й файл за схемою. */
        flagsReachable: z.boolean(),
        /** flags.enabled — вимикач не опущено. */
        enabled: z.boolean(),
        /** Добова стеля токенів цього інстанса не вичерпана. */
        tokenBudget: z.boolean(),
        /** Добова стеля викликів мовлення/транскрипції цього інстанса не вичерпана. */
        audioBudget: z.boolean(),
      })
      .strict(),
    /** Версія застосунку: коміт, з якого зібрано деплой (VERCEL_GIT_COMMIT_SHA), або 'local'. */
    version: z.string(),
    detail: z.string(),
  })
  .strict();

export type ReadyResponse = z.infer<typeof ReadyResponse>;
