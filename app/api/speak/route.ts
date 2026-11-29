import { SpeakError, SpeakRequest } from '../../../src/speak';
import { speak, TTS_MODEL_ID } from '../../../src/multimodal/speak';
import { spendAudioCall } from '../../../src/budget';
import { gate } from '../../../src/guard';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const fail = (status: number, reason: SpeakError['reason'], message: string) => Response.json({ ok: false, reason, message } satisfies SpeakError, { status });

/** POST {text} → сирі байти аудіо від generateSpeech (gemini-3.8-flash-tts, «Free of charge»). */
export async function POST(req: Request) {
  const parsed = SpeakRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(400, 'invalid', 'Потрібне поле text: 1–1000 символів, без інших полів.');
  const g = await gate('audio');
  if (!g.ok) return fail(g.status, g.reason, g.message);
  try {
    spendAudioCall();
    const audio = await speak(parsed.data.text);
    return new Response(audio.bytes as Uint8Array<ArrayBuffer>, {
      headers: { 'content-type': audio.mediaType, 'x-audio-format': audio.format, 'x-model': TTS_MODEL_ID },
    });
  } catch (error) {
    const e = error as { statusCode?: number; message?: string };
    const quota = e.statusCode === 429 || /RESOURCE_EXHAUSTED|quota/i.test(e.message ?? '');
    return fail(quota ? 429 : 502, quota ? 'quota' : 'model', quota ? 'Квота мовлення вичерпана — спробуйте завтра.' : `Синтез не вдався: ${(e.message ?? '').split('\n')[0]!.slice(0, 160)}`);
  }
}
