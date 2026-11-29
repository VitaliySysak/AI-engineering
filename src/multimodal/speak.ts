/**
 * Вихід мультимодального шляху (Лабораторна 4, крок 05): мовлення й транскрипція на моделях, позначених на сторінці тарифів
 * Gemini API як «Free of charge». generateSpeech і transcribe в ai@7 НЕ експериментальні; experimental_* — застарілі аліаси.
 * Значень voice / outputFormat / language курс не називає — функції йдуть без них (див. docs/lab4/multimodal.md).
 */
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateSpeech, transcribe } from 'ai';

/** «Free of charge» на безкоштовному рівні. Не gemini-2.5-pro-preview-tts — вона «Not available». */
export const TTS_MODEL_ID = 'gemini-3.8-flash-tts';
export const STT_MODEL_ID = 'gemini-3.5-transcribe';

/** Ключ: GOOGLE_GENERATIVE_AI_API_KEY (типова назва провайдера) або GEMINI_API_KEY (так він названий у цьому проєкті). */
export function google() {
  return createGoogleGenerativeAI({ apiKey: process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY || '' });
}

export async function speak(text: string, abortSignal?: AbortSignal) {
  const res = await generateSpeech({ model: google().speech(TTS_MODEL_ID), text, maxRetries: 0, ...(abortSignal === undefined ? {} : { abortSignal }) });
  return { bytes: res.audio.uint8Array, mediaType: res.audio.mediaType, format: res.audio.format, warnings: res.warnings.length };
}

export async function listen(audio: Uint8Array, abortSignal?: AbortSignal) {
  const res = await transcribe({ model: google().transcription(STT_MODEL_ID), audio, maxRetries: 0, ...(abortSignal === undefined ? {} : { abortSignal }) });
  return { text: res.text, language: res.language ?? null, seconds: res.durationInSeconds ?? null };
}
