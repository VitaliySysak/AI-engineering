# Лабораторна 4 · brownfield і продакшн — пакет доказів

Автор: Сисак Віталій Романович, група 4cs-43. Курсовий репозиторій: https://github.com/VitaliySysak/AI-engineering ·
форк чужого проєкту: https://github.com/VitaliySysak/axios (оригінал — https://github.com/axios/axios, MIT) ·
задеплоєний застосунок: https://ai-lab1-sage.vercel.app/multimodal.

Поданий SHA курсового репозиторію: **`a620a54`** (останній коміт із кодом і доказами; наступний коміт додає лише це посилання в README).

Розповідь «що було → що зроблено → що зʼясувалося» — [report.md](report.md); план захисту й демонстрації — [defense.md](defense.md).

## Таблиця прийняття

| критерій | крок | доказ | стан |
|---|---|---|---|
| Той самий курсовий репозиторій; `docs/lab1–3` на місці; нові докази в `docs/lab4/` | брама | [docs/](../) | так |
| CI на `main` зелений на поданому SHA (типи, лінт, тести, збірка) | брама | `a620a54`: [gates — types, lint, tests, build, record — success](https://github.com/VitaliySysak/AI-engineering/actions/runs/46391440297), [CI — success](https://github.com/VitaliySysak/AI-engineering/actions/runs/46391440248) | так. `evals` (брама Лаб. 3) на `main` пропускається за умовою workflow; на гілках кроків 04–05 вона падала на таймауті через ліміти Gemini (429) — див. [autonomy-log.md](autonomy-log.md), сесія 6 |
| Обидва репозиторії публічні | брама | курсовий і форк — посилання вгорі | так (перевірка в приватному вікні — автор) |
| Чужий проєкт — не мій і не одногрупника; ліцензія збережена й записана | брама | [context.md](context.md) (MIT, permalink на `LICENSE` форка); вибір серед 10 кандидатів | так |
| Харнес Лаб. 3 прогнався по чужому коду | брама | [traces/harness-fork/](traces/harness-fork/) — `f-01` (приймання 3/3, **заблоковано брамою безпеки** через адресу в прикладі), `f-02` (pass, 13,5 с); обгортка [scripts/harness/run-fork-task.ts](../../scripts/harness/run-fork-task.ts) над `runTaskTraced`/`claudeRunner`; артефакти з дифом — у форку `lab4-evidence/harness/` | так |
| Журнал автономності ≥ 6 сесій | брама | [autonomy-log.md](autonomy-log.md) — 7 сесій, у кожній репозиторій | так |
| Без обходу дозволів: `dontAsk` + перелік, ізоляція worktree | брама | [change.md](change.md) §4, [context.md](context.md) (режим plan), прогони харнеса `--permission-mode dontAsk --allowedTools …` у git worktree | так |
| Агент не редагував тести у зміні кроку 02 | брама | [change.md](change.md): `--disallowedTools "Edit(tests/**)"`, `git diff --stat -- tests/` порожній; тест кроку 01 — окремий коміт `c99ba7cc` | так |
| Немає секретів і персональних даних | брама | [hardening.md](hardening.md): історія (2 команди, 0 збігів), `.env.example` без значень, траси без вмісту | так |
| Відновлений контекст чужого проєкту | 00 | [context.md](context.md) | так; перевірка одногрупником — **не виконана** (перенесено на 08) |
| Характеризаційні тести фіксують поточну поведінку і проходять | 01 | [characterization.md](characterization.md): 8 тестів, мутації 43/43 | так |
| Обмежена зміна з доказами і виконаний відкат | 02 | [change.md](change.md), [rollback.md](rollback.md) | так |
| Мультиагентна функціональність із бюджетом | 03 | [multiagent.md](multiagent.md): вердикт «не окупилося» | так |
| Памʼять харнеса і глибоке дослідження | 04 | [memory.md](memory.md) | так |
| Мультимодальний вхід і мовлення / транскрипція | 05 | [multimodal.md](multimodal.md): 12 випадків на Production | так; квота з AI Studio — [знімок](aistudio-rate-limit.png) |
| Зміцнення деплою | 06 | [hardening.md](hardening.md) | так: вимикач, стеля (429 `budget`) і правило частоти Firewall (20/хв на IP, 429 з 21-го запиту) перевірено на Production; знімки — [правило](hardening-rate-rule.png), [захист Preview](hardening-protection.png) |
| Аудит вартості | 07 | [cost.md](cost.md) | так |
| Взаємна відтворюваність у парах | 08 | [repro.md](repro.md) | **ні — обміну з партнером не було** |
| README, числа, висновок, зауваження передзахисту | 09 | цей файл | так, крім передзахисту (заняття 14 ще не було) |

## Інструменти й моделі

| роль | інструмент / модель | версія |
|---|---|---|
| сесія-помічник | Claude Code (desktop) · Opus 5.5 `claude-opus-5-5` | 2.1.302 |
| агент читання форка (крок 00) | `claude -p --permission-mode plan --tools Read,Grep,Glob` → `claude-sonnet-5-5` | 2.1.302 |
| виконавець зміни й харнеса на форку (кроки 02, брама) | `claude -p --model haiku --permission-mode dontAsk` → `claude-haiku-5-5` | 2.1.302 |
| читачі, звід, дослідник, мультимодальний вхід | Google `gemini-3.5-flash-lite` (free tier) через `@ai-sdk/google` | 4.0.82 |
| верифікатор іншої родини | OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` | `@openrouter/ai-sdk-provider` 3.x |
| мовлення / транскрипція | `gemini-3.8-flash-tts`, `gemini-3.5-transcribe` | — |
| SDK, тести | `ai` 7.0.148, Next.js 16.3.4, Vitest; мутації `@stryker-mutator/core` 10.0.0; аналіз — dependency-cruiser 18.7.0, madge 8.0.0, jscpd 5.4.2, eslint 10.13.0 | — |
| телеметрія | Langfuse Cloud (OTLP/HTTP) | — |

## Числа в одному місці

| що | число | де |
|---|---|---|
| характеризація | 8 тестів, гілки 94,44 % → 100 %, мутації 43/43 убито | [characterization.md](characterization.md) |
| розгалуження проти одного агента | +19 % часу до відповіді, ×2,3 викликів, якість без змін | [multiagent.md](multiagent.md) |
| памʼять | брама 2/5 без памʼяті → 0/5 (v1) → 1/5 (v2); складених тверджень 4 → 6 → 5 | [memory.md](memory.md) |
| мультимодальний набір | 7/12 pass^3, 0 змістових провалів, «не знаю» на нечитабельному 0 вгадувань | [multimodal.md](multimodal.md) |
| вартість | A: 12,5 викликів на одну пройдену задачу, B: 28; Gemini free — 15 RPM / 250K TPM / 500 RPD; першим впирається денний ліміт безкоштовного верифікатора OpenRouter (≈50) | [cost.md](cost.md) |

**Висновок, який можна перевірити:** на безкоштовному рівні вузьке місце агентного продукту — не модель і не час функції, а
**ліміт запитів провайдера** — за хвилину (15 RPM, пік у мене 21) і за добу (500 Gemini, ≈50 у безкоштовного верифікатора); тому кожна архітектурна «покращка», що множить запити (розгалуження, памʼять у промпті, повтори), має
доводити виграш числами. У моїх вимірах жодна не довела: розгалуження й памʼять лишилися за перемикачем / без впливу, а
виграли прості речі — детерміновані перевірки (сигнатура файлу, `cite-check`, верифікатор на fan-in), які не витрачають квоту.
Перевірити: `npx tsx scripts/multi/summarize-runs.ts --since 2026-11-25T12:30:00Z` і `npx tsx scripts/harness/cost-report.ts`.

## Як повторити прогін

```
git clone -c core.autocrlf=false https://github.com/VitaliySysak/axios.git axios
git -C axios switch lab4/step-00 && (cd axios && npm ci)
git clone https://github.com/VitaliySysak/AI-engineering.git && cd AI-engineering && npm ci
npm run typecheck && npm run lint && npm test && npm run build
npx tsx scripts/harness/run-fork-task.ts docs/lab4/fork-tasks.jsonl --id f-02   # потрібна підписка Claude Code; форк — у ../axios
npx tsx scripts/cite-check.ts                                                    # цитати дослідження, лише git
npx tsx scripts/multimodal/run-cases.ts --base https://ai-lab1-sage.vercel.app --k 1
```

Прогони з ключами (`run-multi.ts`, `run-research.ts`) потребують власних `GEMINI_API_KEY`, `OPENROUTER_API_KEY`,
`OPENROUTER_MODEL` у `.env.local` (імена — у `.env.example`) і запускаються з `npx tsx --env-file=.env.local …`.

## Зауваження передзахисту

Передзахисту (заняття 14) ще не було — розділ «зауваження → що виправлено → коміт» заповнюється після нього.
