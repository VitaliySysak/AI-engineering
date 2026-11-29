/**
 * Харнес Лабораторної 3 на ЧУЖОМУ коді (Лабораторна 4, брама «харнес прогнався по чужому проєкту»).
 * Той самий виконавець і та сама задача, що в run-queue.ts — runTaskTraced + claudeRunner (`claude -p`, `--permission-mode
 * dontAsk`, явний `--allowedTools`, бюджет ходів і доларів), — але git worktree створюється у ФОРКУ axios від коміту
 * з характеризаційними тестами кроку 01.
 *
 *   npx tsx scripts/harness/run-fork-task.ts docs/lab4/fork-tasks.jsonl --id f-01
 *
 * ВИТРАЧАЄ ЛІМІТ ПІДПИСКИ (claude -p). Артефакт (patch.diff, вивід агента) лишається у форку — він містить чужий код;
 * у курсовий репозиторій іде лише run.json (журнал без коду) у docs/lab4/traces/harness-fork/.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { mayRun, recordOutcome } from '../../src/harness/breaker';
import { startTelemetry } from '../../src/telemetry/otel';
import { CLAUDE_MODEL, classifyOutcome, claudeRunner, runTaskTraced, type Task } from './run-task';

/** Коміт форка з характеризаційними тестами кроку 01 (нульова точка + тести, код axios не змінено). */
export const FORK_BASE = 'c99ba7ccaaac34310e0e9fa6ed9d22252164d195';

const args = process.argv.slice(2);
const file = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--id') ?? 'docs/lab4/fork-tasks.jsonl';
const onlyId = args.includes('--id') ? args[args.indexOf('--id') + 1] : undefined;
const FORK = resolve(process.env.FORK_DIR ?? '../axios');

const tasks = readFileSync(file, 'utf8').replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Task).filter((t) => onlyId === undefined || t.id === onlyId);
if (tasks.length === 0) throw new Error(`у ${file} немає задач`);

// Без ключів Langfuse: startTelemetry() типово читає їх із файлу секретів, а цей прогін запускає агент.
// Журнал прогону — run.json; спани локальні (DISCARD), traceId у журналі все одно є.
const telemetry = startTelemetry({});
const git = (a: string[], cwd = FORK) => execFileSync('git', a, { cwd, encoding: 'utf8' });

try {
  for (const task of tasks) {
    const gate = mayRun();
    if (!gate.allow) {
      console.log(`Брейкер не пускає ${task.id}: ${gate.why}`);
      break;
    }
    const tree = resolve(FORK, '..', 'harness-runs', `fork-${task.id}`);
    if (existsSync(tree)) throw new Error(`${tree} вже існує — git -C ${FORK} worktree remove ${tree} --force`);
    git(['worktree', 'add', '-B', `harness/${task.id}`, tree, FORK_BASE]);
    const modules = join(tree, 'node_modules');
    symlinkSync(join(FORK, 'node_modules'), modules, 'junction');
    try {
      const outDir = join(FORK, 'lab4-evidence', 'harness');
      const rec = runTaskTraced(task, { runner: claudeRunner, agentPath: 'claude-code -p', model: CLAUDE_MODEL, worktree: tree, outDir }, telemetry.target);
      recordOutcome(classifyOutcome(rec));
      // у курсовий — лише журнал без коду
      const keep = join('docs', 'lab4', 'traces', 'harness-fork');
      mkdirSync(keep, { recursive: true });
      const out = join(keep, `${basename(rec.artifact_dir)}.json`);
      writeFileSync(out, `${JSON.stringify({ ...rec, artifact_dir: `axios:lab4-evidence/harness/${basename(rec.artifact_dir)}`, fork_base: FORK_BASE, repo: 'fork' }, null, 2)}\n`, 'utf8');
      console.log(`${task.id}: ${rec.exit_status} · acceptance ${rec.acceptance_passed ? 'pass' : 'FAIL'} · ${rec.duration_s} с · журнал ${out}`);
      console.log(`основний checkout форка після прогону: ${git(['status', '--porcelain']).trim() === '' ? 'чистий' : 'ЗМІНЕНО'}`);
    } finally {
      if (existsSync(modules)) unlinkSync(modules); // junction знімається, справжній node_modules форка лишається
      git(['worktree', 'remove', tree, '--force']);
    }
  }
} finally {
  await telemetry.shutdown();
}
