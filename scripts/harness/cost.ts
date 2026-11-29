/**
 * Облік вартості по задачах (Лабораторна 4, крок 07). Без мережі. Джерело — журнал мультиагентних прогонів кроку 03
 * (docs/lab4/traces/multi-runs.jsonl): у кожному рядку spent — сума totalUsage УСІХ викликів задачі (гілки, звід,
 * верифікатор), а не usage останнього кроку (див. add() у src/multi/budget.ts і r.totalUsage у src/multi/fanout.ts).
 *
 *   npx tsx scripts/harness/cost.ts            # пише docs/lab4/traces/cost-A-single.jsonl і cost-B-fanout.jsonl
 *
 * Кеш-читання, кеш-запис і reasoning журнал прогонів НЕ записував (лише input/output) — у записі це null і в таблиці
 * «не записано»; те, що провайдер повідомляє в трасах, — окремим рядком у cost.md.
 */
import { readFileSync, writeFileSync } from 'node:fs';

import type { RunRow } from '../../src/multi/write-lane';

/** Один запис на задачу. null — НЕ повідомлено / не записано, і в сумі він не стає нулем. */
export type CostRow = {
  config: 'A-single' | 'B-fanout';
  task: string;
  at: string;
  passed: boolean;
  infraFailed: boolean;
  calls: number;
  input: number | null;
  output: number | null;
  cacheRead: number | null;
  cacheWrite: number | null;
  reasoning: number | null;
  unreportedCalls: number;
  wallMs: number;
  traceId: string | null;
};

export function infraFailed(r: RunRow): boolean {
  return (r.errors ?? []).some((e) => e.status === 503 || e.status === 404 || e.name === 'AbortError' || /Cannot connect to API|ENOTFOUND|Connect Timeout/i.test(e.message));
}

export function toCostRow(r: RunRow): CostRow {
  return {
    config: r.mode === 'single' ? 'A-single' : 'B-fanout',
    task: r.qid,
    at: r.at,
    passed: !r.blocked,
    infraFailed: infraFailed(r),
    calls: r.spent.calls,
    // Якщо жоден виклик не повідомив токенів — null, а не 0.
    input: r.spent.unreported === r.spent.calls ? null : r.spent.input,
    output: r.spent.unreported === r.spent.calls ? null : r.spent.output,
    cacheRead: null,
    cacheWrite: null,
    reasoning: null,
    unreportedCalls: r.spent.unreported,
    wallMs: r.wallMs,
    traceId: r.traceId,
  };
}

/** Зведення конфігурації: суми лише з відомих значень + скільки невідомих; частка й токени на одну пройдену. */
export function summarise(rows: CostRow[]) {
  const known = (f: (r: CostRow) => number | null) => rows.map(f).filter((x): x is number => x !== null);
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
  const passed = rows.filter((r) => r.passed).length;
  const tokens = sum(known((r) => r.input)) + sum(known((r) => r.output));
  const sorted = [...rows.map((r) => r.wallMs)].sort((a, b) => a - b);
  return {
    tasks: rows.length,
    passed,
    passRate: rows.length === 0 ? 0 : passed / rows.length,
    calls: sum(rows.map((r) => r.calls)),
    input: sum(known((r) => r.input)),
    output: sum(known((r) => r.output)),
    inputUnknown: rows.filter((r) => r.input === null).length,
    tokens,
    tokensPerPassed: passed === 0 ? null : Math.round(tokens / passed),
    callsPerPassed: passed === 0 ? null : +(sum(rows.map((r) => r.calls)) / passed).toFixed(1),
    wallMedianMs: sorted[Math.floor(sorted.length / 2)] ?? 0,
    unreportedCalls: sum(rows.map((r) => r.unreportedCalls)),
  };
}

/** Банк задач — пʼять питань кроку 03; прогони з типовим бюджетом, від since. */
export function collect(since: string, file = 'docs/lab4/traces/multi-runs.jsonl'): CostRow[] {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.trim() !== '')
    .map((l) => JSON.parse(l) as RunRow)
    .filter((r) => r.at >= since && !r.memory && r.budget.tokenCeiling === 250_000)
    .map(toCostRow);
}

if (process.argv[1]?.endsWith('cost.ts')) {
  const since = process.argv[2] ?? '2026-11-25T12:30:00Z';
  const rows = collect(since);
  for (const config of ['A-single', 'B-fanout'] as const) {
    const out = rows.filter((r) => r.config === config);
    writeFileSync(`docs/lab4/traces/cost-${config}.jsonl`, out.map((r) => JSON.stringify(r)).join('\n') + '\n');
    console.log(`cost-${config}.jsonl: ${out.length} задач`);
  }
}
