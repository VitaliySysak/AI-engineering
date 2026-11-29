/**
 * Прогноз вхідних токенів файлу (Лабораторна 4, крок 05) — для порівняння з РІЗНИЦЕЮ «виклик із файлом мінус текстова
 * база», а не з повним inputTokens. Без мережі.
 */

/** PDF: «Each document page is equivalent to 258 tokens». */
export const pdfTokens = (pages: number) => pages * 258;

/** Зображення: 258 токенів, якщо ОБИДВІ сторони ≤ 384 px; інакше плитки 768×768 по 258 токенів. */
export function imageTokens(w: number, h: number): number {
  if (w <= 384 && h <= 384) return 258;
  return Math.ceil(w / 768) * Math.ceil(h / 768) * 258;
}

/** Аудіо: «32 tokens per second of audio (1 minute = 1,920 tokens)». */
export const audioTokens = (seconds: number) => Math.ceil(seconds) * 32;

/** Розміри PNG з блоку IHDR (байти 16–23). */
export function pngSize(b: Uint8Array): { w: number; h: number } | undefined {
  if (b.length < 24 || b[12] !== 0x49 || b[13] !== 0x48 || b[14] !== 0x44 || b[15] !== 0x52) return undefined;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return { w: v.getUint32(16), h: v.getUint32(20) };
}

/** Розміри JPEG з першого маркера SOFn. */
export function jpegSize(b: Uint8Array): { w: number; h: number } | undefined {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return undefined;
    const marker = b[i + 1]!;
    const len = (b[i + 2]! << 8) | b[i + 3]!;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: (b[i + 5]! << 8) | b[i + 6]!, w: (b[i + 7]! << 8) | b[i + 8]! };
    }
    i += 2 + len;
  }
  return undefined;
}

/** Кількість сторінок PDF за обʼєктами `/Type /Page` (без `/Pages`). Для власних простих PDF — точно; для чужих — оцінка. */
export function pdfPageCount(b: Uint8Array): number {
  const text = new TextDecoder('latin1').decode(b);
  return (text.match(/\/Type\s*\/Page(?!s)\b/g) ?? []).length;
}

/** Прогноз для файлу білого списку; undefined — прогнозу немає (невідомі розміри). */
export function predictTokens(bytes: Uint8Array, mediaType: string): number | undefined {
  if (mediaType === 'application/pdf') return pdfTokens(pdfPageCount(bytes));
  const size = mediaType === 'image/png' ? pngSize(bytes) : mediaType === 'image/jpeg' ? jpegSize(bytes) : undefined;
  return size === undefined ? undefined : imageTokens(size.w, size.h);
}
