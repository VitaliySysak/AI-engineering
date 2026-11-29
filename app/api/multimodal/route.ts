import { MultimodalResponse } from '../../../src/multimodal';
import { askAboutFile, VISION_MODEL_ID } from '../../../src/multimodal/ask';
import { checkUpload, humanReason, MAX_BYTES, MAX_QUESTION } from '../../../src/multimodal/limits';
import { predictTokens } from '../../../src/multimodal/predict';
import { google } from '../../../src/multimodal/speak';
import { spendTokens } from '../../../src/budget';
import { flushTelemetryAfterResponse, gate } from '../../../src/guard';
import { withTaskSpan } from '../../../src/telemetry/task-span';

export const dynamic = 'force-dynamic'; // відповідь залежить від завантаженого файлу
export const maxDuration = 60; // Hobby: максимум 300 с; мультимодальний виклик укладається в десятки секунд

type Rejection = Extract<MultimodalResponse, { ok: false }>;
const reject = (status: number, reason: Rejection['reason'], detail: string, message: string) =>
  Response.json({ ok: false, reason, detail, message } satisfies MultimodalResponse, { status });

/**
 * POST multipart: `question` (обовʼязково) і `file` (необовʼязково: без файлу — текстова база для прогнозу токенів).
 * Тип файлу — той, що заявив клієнт (`file.type` або поле `mediaType`), і він звіряється з сигнатурою байтів.
 */
export async function POST(req: Request) {
  // Тіло понад MAX_BYTES із запасом сюди на Vercel не дійде (413 платформи); локально ловимо самі.
  const declaredLength = Number(req.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_BYTES + 100_000) {
    return reject(413, 'size', `${declaredLength} B`, humanReason({ ok: false, reason: 'size', detail: `${declaredLength} B` }));
  }
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return reject(400, 'missing', 'тіло не multipart/form-data', 'Надішліть форму з полем question і, за бажанням, file.');
  }
  const question = String(form.get('question') ?? '').trim().slice(0, MAX_QUESTION);
  if (question === '') return reject(400, 'missing', 'немає question', 'Напишіть питання до файлу.');

  const file = form.get('file');
  let upload: { bytes: Uint8Array; mediaType: string; filename: string } | null = null;
  if (file instanceof File) {
    const declared = String(form.get('mediaType') ?? '') || file.type;
    const pre = checkUpload({ size: file.size, declared }); // розмір і тип — до читання байтів
    if (!pre.ok) return reject(pre.reason === 'size' ? 413 : 415, pre.reason, pre.detail, humanReason(pre));
    const bytes = new Uint8Array(await file.arrayBuffer());
    const full = checkUpload({ size: bytes.byteLength, declared, bytes });
    if (!full.ok) return reject(full.reason === 'mismatch' ? 422 : 415, full.reason, full.detail, humanReason(full));
    upload = { bytes, mediaType: full.type, filename: file.name };
  }

  // Вимикач і стеля — ПІСЛЯ перевірок файлу (вони без мережі) і ПЕРЕД викликом моделі.
  const g = await gate('tokens');
  if (!g.ok) return reject(g.status, g.reason, g.detail, g.message);

  flushTelemetryAfterResponse();
  const taskId = `mm-${Date.now().toString(36)}`;
  try {
    const { r, traceId } = await withTaskSpan('lab4-multimodal', taskId, async (traceId) => ({ r: await askAboutFile({ model: google()(VISION_MODEL_ID), question, file: upload, taskId }), traceId }));
    spendTokens(r.usage.inputTokens, r.usage.outputTokens);
    return Response.json({
      ok: true,
      ...r,
      traceId,
      taskId,
      mediaType: upload?.mediaType ?? null,
      predictedTokens: upload === null ? null : predictTokens(upload.bytes, upload.mediaType) ?? null,
      model: VISION_MODEL_ID,
    } satisfies MultimodalResponse);
  } catch (error) {
    const e = error as { statusCode?: number; message?: string };
    const quota = e.statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(e.message ?? '');
    return reject(quota ? 429 : 502, quota ? 'quota' : 'model', (e.message ?? String(error)).split('\n')[0]!.slice(0, 200), quota ? 'Денна квота безкоштовного рівня вичерпана — спробуйте завтра.' : 'Модель не відповіла — спробуйте ще раз.');
  }
}
