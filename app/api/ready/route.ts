import { canCallAudio, canSpendTokens } from '../../../src/budget';
import { readFlags } from '../../../src/flags';
import { ReadyResponse } from '../../../src/ready';

export const dynamic = 'force-dynamic'; // стан прапорців і стелі змінюється між запитами

/** «Мені можна давати запит»: ключ є, сховище прапорців відповідає, вимикач піднято, стелю не вичерпано. Без виклику моделі. */
export async function GET() {
  const key = Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY);
  const f = await readFlags();
  const checks = {
    key,
    flagsReachable: f.ok,
    enabled: f.ok && f.flags.enabled,
    tokenBudget: f.ok && canSpendTokens(f.flags.dailyTokenCeiling).ok,
    audioBudget: f.ok && canCallAudio(f.flags.dailyAudioCalls).ok,
  };
  const ready = Object.values(checks).every(Boolean);
  const body: ReadyResponse = {
    ready,
    checks,
    version: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'local',
    detail: f.ok ? `прапорці прочитано за ${f.ms} мс` : f.why,
  };
  return Response.json(body, { status: ready ? 200 : 503 });
}
