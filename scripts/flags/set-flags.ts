/**
 * Зміна прапорців без деплою (Лабораторна 4, крок 06): новий коміт у гілку `flags` з оновленим flags.json і push.
 * Робоча гілка не перемикається — лише git plumbing.
 *
 *   npx tsx scripts/flags/set-flags.ts enabled=false
 *   npx tsx scripts/flags/set-flags.ts dailyTokenCeiling=1500
 */
import { execFileSync } from 'node:child_process';

import { flagsSchema, type Flags } from '../../src/flags';

const git = (args: string[], input?: string) => execFileSync('git', args, { encoding: 'utf8', ...(input === undefined ? {} : { input }) }).trim();

export function applyArgs(current: Flags, args: string[]): Flags {
  const next: Record<string, unknown> = { ...current };
  for (const a of args) {
    const [k, v] = a.split('=');
    if (k === undefined || v === undefined || !(k in current)) throw new Error(`невідомий прапорець: ${a}`);
    next[k] = v === 'true' ? true : v === 'false' ? false : Number(v);
  }
  return flagsSchema.parse(next);
}

function main(): void {
  git(['fetch', '-q', 'origin', 'flags']);
  const current = flagsSchema.parse(JSON.parse(git(['show', 'origin/flags:flags.json'])));
  const next = applyArgs(current, process.argv.slice(2));
  const blob = git(['hash-object', '-w', '--stdin'], `${JSON.stringify(next, null, 2)}\n`);
  const readme = git(['rev-parse', 'origin/flags:README.md']);
  const tree = git(['mktree'], `100644 blob ${blob}\tflags.json\n100644 blob ${readme}\tREADME.md\n`);
  const commit = git(['-c', 'user.name=Vitalii', 'commit-tree', tree, '-p', 'origin/flags', '-m', `chore: прапорці ${process.argv.slice(2).join(' ')}`]);
  git(['push', '-q', 'origin', `${commit}:refs/heads/flags`]);
  console.log(`${new Date().toISOString()} flags ${commit.slice(0, 7)}: ${JSON.stringify(next)}`);
}

if (process.argv[1]?.endsWith('set-flags.ts')) main();
