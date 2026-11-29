/**
 * Питання до файлу (Лабораторна 4, крок 05): FilePart з обовʼязковим mediaType на моделі безкоштовного рівня.
 * Перевірки розміру, типу й сигнатури — у limits.ts, і вони йдуть ДО цього виклику.
 */
import { performance } from 'node:perf_hooks';

import { generateText } from 'ai';

import { CATALOG } from '../models';

type Model = Parameters<typeof generateText>[0]['model'];

/** Модель входу — з реєстру, безкоштовна (Gemini free tier). */
export const VISION_MODEL_ID = CATALOG['gemini-3.5-flash-lite'].id;

export const INSTRUCTION = [
  'Відповідай українською, одним-двома реченнями, лише за вмістом наданого файлу.',
  'Якщо відповіді у файлі немає або файл нечитабельний — відповідай рівно «не знаю» і нічого не вгадуй.',
  'Для PDF наприкінці вкажи номер сторінки у форматі «(сторінка N)», де N — номер сторінки, на якій знайдено відповідь.',
].join(' ');

/** Номер сторінки з цитати відповіді — детерміновано, без моделі. */
export function parsePage(text: string): number | null {
  // \w у JS кирилицю не бачить — закінчення слова «сторінка» перелічено явно
  const m = text.match(/(?:сторінк[а-яіїєґ]*|стор\.|page)\s*(\d{1,4})/iu);
  return m === null ? null : Number(m[1]);
}

/** Модель відмовилась: «не знаю» / «немає відповіді» / англійське «I don't know». */
export function saysUnknown(text: string): boolean {
  return /не\s+знаю|немає\s+(?:відповіді|інформації)|не\s+можу\s+(?:прочитати|визначити)|i\s+don'?t\s+know/i.test(text);
}

export type AskResult = { answer: string; page: number | null; unknown: boolean; usage: { inputTokens: number | null; outputTokens: number | null }; ms: number };

/**
 * file === null — текстова база: ТОЙ САМИЙ промпт без файлу. Прогноз токенів файлу порівнюється з різницею між викликом
 * із файлом і цією базою, а не з повним inputTokens.
 */
export async function askAboutFile(args: { model: Model; question: string; file: { bytes: Uint8Array; mediaType: string; filename?: string } | null; abortSignal?: AbortSignal; taskId?: string }): Promise<AskResult> {
  const t0 = performance.now();
  const r = await generateText({
    model: args.model,
    maxRetries: 0, // на безкоштовному рівні кожен повтор — ще один запит із денного ліміту
    ...(args.abortSignal === undefined ? {} : { abortSignal: args.abortSignal }),
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: `${args.question}\n${INSTRUCTION}` },
          // FilePart: mediaType ОБОВʼЯЗКОВИЙ; data — тегована форма з сирими байтами (файл уже в памʼяті функції).
          ...(args.file === null ? [] : [{ type: 'file' as const, mediaType: args.file.mediaType, ...(args.file.filename === undefined ? {} : { filename: args.file.filename }), data: { type: 'data' as const, data: args.file.bytes } }]),
        ],
      },
    ],
    // functionId → gen_ai.agent.name: за ним (і за taskId) прогін шукається в Langfuse
    telemetry: { isEnabled: true, functionId: `${args.taskId ?? 'multimodal'}/${args.file?.mediaType ?? 'text-baseline'}`, recordInputs: false, recordOutputs: false },
  });
  return {
    answer: r.text.trim(),
    page: parsePage(r.text),
    unknown: saysUnknown(r.text),
    usage: { inputTokens: r.totalUsage.inputTokens ?? null, outputTokens: r.totalUsage.outputTokens ?? null },
    ms: Math.round(performance.now() - t0),
  };
}
