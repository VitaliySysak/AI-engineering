/**
 * Межі мультимодального входу (Лабораторна 4, крок 05). Модуль без мережі й без Node-API: його імпортує і сервер
 * (app/api/multimodal/route.ts), і браузер (app/multimodal/page.tsx) — ТА САМА константа в обох місцях.
 */

/** Білий список — із переліку MIME, який приймає Gemini для зображень і документів. Усе інше відхиляємо самі, до моделі. */
export const ALLOWED = ['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'application/pdf'] as const;
export type AllowedType = (typeof ALLOWED)[number];

/**
 * Ліміт файлу СВІДОМО нижчий за 4,5 MB тіла функції Vercel Hobby (понад це — 413 FUNCTION_PAYLOAD_TOO_LARGE ще до нашого
 * коду). Файл їде multipart-ом, тобто сирими байтами, без base64; запас ≈1,5 MB покриває межі multipart і поле питання.
 * Якби клієнт слав base64 у JSON, ліміт був би ≈3,3 MB сирих байтів (base64 роздуває на ≈1/3).
 */
export const MAX_BYTES = 3_000_000;
/** Межа тіла функції Vercel Hobby, документована платформою. */
export const PLATFORM_BODY_LIMIT = 4_500_000;
/** Найдовше питання й текст для озвучення. */
export const MAX_QUESTION = 500;
export const MAX_SPEAK_TEXT = 1000;

export const isAllowed = (t: string): t is AllowedType => (ALLOWED as readonly string[]).includes(t);

/**
 * Справжній тип за сигнатурою перших байтів — лише для типів білого списку (і TIFF, щоб назвати його у відмові).
 * Це НЕ розбір розширення: розширення й заявлений клієнтом тип можуть брехати (випадок mm-10).
 * Курс радить detectMediaType з @ai-sdk/provider-utils; він не оголошений у залежностях проєкту — див. docs/lab4/multimodal.md.
 */
export function sniff(b: Uint8Array): string | undefined {
  const at = (i: number, ...xs: number[]) => xs.every((x, k) => b[i + k] === x);
  const ascii = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  if (ascii(4, 'ftyp') && (ascii(8, 'heic') || ascii(8, 'heix') || ascii(8, 'mif1') || ascii(8, 'msf1'))) return ascii(8, 'heic') || ascii(8, 'heix') ? 'image/heic' : 'image/heif';
  if (ascii(0, '%PDF-')) return 'application/pdf';
  if (at(0, 0x49, 0x49, 0x2a, 0x00) || at(0, 0x4d, 0x4d, 0x00, 0x2a)) return 'image/tiff';
  return undefined;
}

export type UploadCheck = { ok: true; type: AllowedType } | { ok: false; reason: 'size' | 'mediaType' | 'mismatch' | 'empty'; detail: string };

/** Перевірка, однакова для браузера (без байтів) і сервера (з байтами). Порядок: розмір → тип → сигнатура. */
export function checkUpload(f: { size: number; declared: string; bytes?: Uint8Array }): UploadCheck {
  if (f.size === 0) return { ok: false, reason: 'empty', detail: 'порожній файл' };
  if (f.size > MAX_BYTES) return { ok: false, reason: 'size', detail: `${f.size} B > ${MAX_BYTES} B` };
  if (!isAllowed(f.declared)) return { ok: false, reason: 'mediaType', detail: f.declared || 'тип не вказано' };
  if (f.bytes !== undefined) {
    const actual = sniff(f.bytes);
    if (actual !== f.declared) return { ok: false, reason: 'mismatch', detail: `заявлено ${f.declared}, за вмістом ${actual ?? 'невідомо'}` };
  }
  return { ok: true, type: f.declared };
}

/** Повідомлення людині — те, що вона бачить замість 413 від платформи. */
export function humanReason(c: Exclude<UploadCheck, { ok: true }>): string {
  switch (c.reason) {
    case 'size':
      return `Файл завеликий: до ${(MAX_BYTES / 1_000_000).toFixed(1)} MB. Стисніть зображення або оберіть менший документ.`;
    case 'mediaType':
      return `Цей тип не приймається (${c.detail}). Можна: PNG, JPEG, WEBP, HEIC/HEIF, PDF.`;
    case 'mismatch':
      return `Вміст файлу не відповідає його типу (${c.detail}).`;
    case 'empty':
      return 'Файл порожній.';
  }
}
