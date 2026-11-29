import { performance } from 'node:perf_hooks';

import { MAX_BYTES } from '../../../src/multimodal/limits';
import { listen, STT_MODEL_ID } from '../../../src/multimodal/speak';
import { TranscribeResponse } from '../../../src/transcribe';
import { spendAudioCall } from '../../../src/budget';
import { flushTelemetryAfterResponse, gate } from '../../../src/guard';
import { withTaskSpan } from '../../../src/telemetry/task-span';

export const dynamic = 'force-dynamic';
export const maxDuration = 60; // довге аудіо впирається не в токени, а в 300 с функції Hobby

type Rejection = Extract<TranscribeResponse, { ok: false }>;
const fail = (status: number, reason: Rejection['reason'], message: string) => Response.json({ ok: false, reason, message } satisfies TranscribeResponse, { status });

/** POST multipart `audio` → текст від transcribe (gemini-3.5-transcribe, «Free of charge»). */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const audio = form?.get('audio');
  if (!(audio instanceof File)) return fail(400, 'missing', 'Надішліть аудіо в полі audio.');
  if (audio.size > MAX_BYTES) return fail(413, 'size', `Аудіо завелике: до ${(MAX_BYTES / 1_000_000).toFixed(1)} MB.`);
  if (!audio.type.startsWith('audio/')) return fail(415, 'mediaType', `Це не аудіо (${audio.type || 'тип не вказано'}).`);
  const g = await gate('audio');
  if (!g.ok) return fail(g.status, g.reason, g.message);
  flushTelemetryAfterResponse();
  const t0 = performance.now();
  try {
    spendAudioCall();
    const bytes = new Uint8Array(await audio.arrayBuffer());
    const { r, traceId } = await withTaskSpan('lab4-transcribe', `stt-${Date.now().toString(36)}`, async (traceId) => ({ r: await listen(bytes), traceId }));
    return Response.json({ ok: true, ...r, model: STT_MODEL_ID, ms: Math.round(performance.now() - t0), traceId } satisfies TranscribeResponse);
  } catch (error) {
    const e = error as { statusCode?: number; message?: string };
    const quota = e.statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(e.message ?? '');
    return fail(quota ? 429 : 502, quota ? 'quota' : 'model', quota ? 'Квота транскрипції вичерпана — спробуйте завтра.' : `Транскрипція не вдалась: ${(e.message ?? '').split('\n')[0]!.slice(0, 160)}`);
  }
}
