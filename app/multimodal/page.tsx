'use client';

import { useState } from 'react';

import { ALLOWED, checkUpload, humanReason, MAX_BYTES } from '../../src/multimodal/limits';

type Answer = { ok: true; answer: string; page: number | null; unknown: boolean } | { ok: false; message: string };

/**
 * Питання до власного зображення чи PDF (Лабораторна 4, крок 05). Розмір і тип перевіряються ТУТ, у браузері, тією самою
 * константою, що й на сервері: запит понад 4,5 MB платформа відхилить 413 ще до серверного коду, і людина не побачила б
 * жодного зрозумілого слова.
 */
export default function MultimodalPage() {
  const [file, setFile] = useState<File | null>(null);
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Answer | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const local = file === null ? null : checkUpload({ size: file.size, declared: file.type });

  async function ask() {
    if (file === null || local === null || !local.ok || question.trim() === '') return;
    setBusy(true);
    setResult(null);
    setAudioUrl(null);
    const form = new FormData();
    form.set('file', file);
    form.set('question', question);
    try {
      const res = await fetch('/api/multimodal', { method: 'POST', body: form });
      const json = res.headers.get('content-type')?.includes('application/json') ? await res.json() : null;
      setResult(json ?? { ok: false, message: res.status === 413 ? 'Файл завеликий для сервера.' : `Помилка ${res.status}` });
    } catch {
      setResult({ ok: false, message: 'Немає звʼязку з сервером.' });
    } finally {
      setBusy(false);
    }
  }

  async function speakAnswer(text: string) {
    const res = await fetch('/api/speak', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: text.slice(0, 1000) }) });
    if (res.ok) setAudioUrl(URL.createObjectURL(await res.blob()));
  }

  return (
    <main style={{ maxWidth: 640, margin: '2rem auto', padding: '0 1rem', fontFamily: 'system-ui, sans-serif' }}>
      <h1>Питання до файлу</h1>
      <p>
        Зображення ({ALLOWED.filter((t) => t.startsWith('image/')).map((t) => t.slice(6).toUpperCase()).join(', ')}) або PDF, до{' '}
        {(MAX_BYTES / 1_000_000).toFixed(1)} MB. Лише власні файли без персональних даних: безкоштовний рівень моделі можуть читати люди-рецензенти.
      </p>
      <input type="file" accept={ALLOWED.join(',')} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      {local !== null && !local.ok && <p role="alert" style={{ color: 'crimson' }}>{humanReason(local)}</p>}
      <p>
        <input style={{ width: '100%' }} placeholder="Ваше питання" value={question} maxLength={500} onChange={(e) => setQuestion(e.target.value)} />
      </p>
      <button disabled={busy || local === null || !local.ok || question.trim() === ''} onClick={ask}>
        {busy ? 'Читаю…' : 'Запитати'}
      </button>
      {result !== null && (
        <section style={{ marginTop: '1rem' }}>
          {result.ok ? (
            <>
              <p>{result.answer}</p>
              {result.page !== null && <p>Сторінка: {result.page}</p>}
              <button onClick={() => speakAnswer(result.answer)}>Озвучити</button>
              {audioUrl !== null && <audio controls src={audioUrl} />}
            </>
          ) : (
            <p role="alert" style={{ color: 'crimson' }}>{result.message}</p>
          )}
        </section>
      )}
    </main>
  );
}
