/**
 * Таблиці вартості для docs/lab4/cost.md (Лабораторна 4, крок 07) — генеруються з cost-*.jsonl, а не набираються руками.
 *   npx tsx scripts/harness/cost-report.ts
 */
import { readdirSync, readFileSync } from 'node:fs';

import { summarise, type CostRow } from './cost';

const dir = 'docs/lab4/traces';
const v = (x: number | null) => (x === null ? 'не записано' : String(x));
const all = readdirSync(dir)
  .filter((f) => /^cost-.*\.jsonl$/.test(f))
  .flatMap((f) => readFileSync(`${dir}/${f}`, 'utf8').split(/\r?\n/).filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as CostRow));

// 1. По задачах ОДНОГО прогону: останній день, у якому прогін `--mode both` дав обидві конфігурації.
const days = [...new Set(all.map((r) => r.at.slice(0, 10)))].sort();
const day = days.filter((d) => ['A-single', 'B-fanout'].every((c) => all.some((r) => r.config === c && r.at.startsWith(d)))).at(-1)!;
const run = all.filter((r) => r.at.startsWith(day)).sort((a, b) => a.task.localeCompare(b.task) || a.config.localeCompare(b.config));
console.log(`### По задачах одного прогону (${run[0]?.at.slice(0, 10)})\n`);
console.log('| конфігурація | задача | пройдено | викликів | вхід | вихід | кеш-читання | кеш-запис | reasoning | не повідомлено (викликів) | час, с |\n|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of run) console.log(`| ${r.config} | ${r.task} | ${r.passed ? 'так' : r.infraFailed ? 'ні (провайдер)' : 'ні'} | ${r.calls} | ${v(r.input)} | ${v(r.output)} | ${v(r.cacheRead)} | ${v(r.cacheWrite)} | ${v(r.reasoning)} | ${r.unreportedCalls} | ${(r.wallMs / 1000).toFixed(1)} |`);

// 2. Порівняння конфігурацій на тому самому банку задач — усі прогони, і окремо без зірваних провайдером.
console.log('\n### Порівняння конфігурацій (той самий банк з 5 питань, однаковий бюджет і брама)\n');
console.log('| конфігурація | вибірка | задач | пройдено | частка | викликів | токенів (вх+вих) | токенів на одну пройдену | викликів на одну пройдену | час до відповіді, медіана, с |\n|---|---|---|---|---|---|---|---|---|---|');
for (const config of ['A-single', 'B-fanout'] as const) {
  for (const [label, rows] of [['усі прогони', all.filter((r) => r.config === config)], ['без зірваних провайдером', all.filter((r) => r.config === config && !r.infraFailed)]] as const) {
    const s = summarise(rows);
    console.log(`| ${config} | ${label} | ${s.tasks} | ${s.passed} | ${(s.passRate * 100).toFixed(0)} % | ${s.calls} | ${s.tokens} | ${s.tokensPerPassed ?? '—'} | ${s.callsPerPassed ?? '—'} | ${(s.wallMedianMs / 1000).toFixed(1)} |`);
  }
}
