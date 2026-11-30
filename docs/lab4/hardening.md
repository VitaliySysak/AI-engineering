# Зміцнення деплою: телеметрія, ліміти витрат, секрети

Застосунок: https://ai-lab1-sage.vercel.app (Vercel Hobby, Production з `main`; на момент доказів — `064245f`).
Модельні маршрути: `POST /api/multimodal`, `POST /api/speak`, `POST /api/transcribe` (крок 05). Службові: `GET /api/health`, `GET /api/ready`.

## Чотири числа платформи (Vercel Hobby)

| число | значення | що на межі | що з цього в дизайні |
|---|---|---|---|
| тривалість функції | 300 с (типова = максимальна) | 504 `FUNCTION_INVOCATION_TIMEOUT` | `maxDuration = 60` на модельних маршрутах; виклик триває 1–7 с |
| памʼять / ЦП | 2 ГБ / 1 vCPU | — | файли до 3 MB у памʼяті — з запасом |
| тіло запиту/відповіді | 4,5 МБ | 413 `FUNCTION_PAYLOAD_TOO_LARGE` до нашого коду | ліміт 3 MB у браузері й на сервері (крок 05; 413 платформи зафіксовано на mm-09) |
| регіон | один (типово `iad1`) | затримка через Атлантику | прийнято; для навчального застосунку без вимог до затримки |

Журнали виконання на Hobby живуть **1 годину**, Log Drains недоступні — тому докази нижче збережено одразу у файли
[traces/](traces/), а телеметрія їде в Langfuse.

## Чеклист із доказами

| пункт | доказ |
|---|---|
| Телеметрія — частина застосунку | [instrumentation.ts](../../instrumentation.ts) → [instrumentation.node.ts](../../instrumentation.node.ts): `NodeSDK` з `LangfuseSpanProcessor` (`exportMode: 'immediate'`, [src/otel/langfuse.ts](../../src/otel/langfuse.ts)) і `registerTelemetry(new LangfuseVercelAiSdkIntegration())` — з Лабораторної 1; Langfuse приймає OTLP/HTTP. Після відповіді спани скидаються явно — `after(forceFlush)` у [src/guard.ts](../../src/guard.ts) (`flushTelemetryAfterResponse`) |
| Вмісту запитів і відповідей у трасі немає | `recordInputs: false, recordOutputs: false` у кожному виклику моделі ([src/multimodal/ask.ts](../../src/multimodal/ask.ts), [src/multi/fanout.ts](../../src/multi/fanout.ts)) |
| Корінний спан запиту і `trace_id` у відповіді й журналі | [src/telemetry/task-span.ts](../../src/telemetry/task-span.ts) — `startActiveSpan('invoke_workflow lab4-multimodal')` з `gen_ai.workflow.name` і `lab4.task_id`; виклик моделі йде всередині, тож `invoke_agent` — його дитина. `traceId` і `taskId` — у тілі відповіді `/api/multimodal` і в журналі прогону набору ([traces/multimodal-runs.jsonl](traces/multimodal-runs.jsonl)); `functionId` = `<taskId>/<mediaType>` лягає в `gen_ai.agent.name`, тож трасу шукають і за задачею. Приклад із Production: `traceId d6b36e4f436bc1aa5b83f221c9aae50a`, `taskId mm-mx1oxcw0` ([traces/hardening-production.txt](traces/hardening-production.txt)) |
| Ключі — тип Secret, не в репозиторії | Vercel → Environment Variables: усі 14 змінних проєкту, зокрема `GEMINI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `OPENROUTER_API_KEY`, `LANGFUSE_*`, мають тип **Secret** (знімок автора в діалозі сесії 6); [.env.example](../../.env.example) — лише імена, без значень (перевірено: жоден рядок не має значення); `.env`, `.env.local`, `.env.*.local` — у [.gitignore](../../.gitignore) |
| Історія без секретів | команди курсу виконав автор (агентові їх блокує хук `guard-env`): (1) файли ключів за всю історію всіх гілок — лише `.env.example`, 7 комітів ([traces/secrets-1-files.txt](traces/secrets-1-files.txt)); (2) перші 8 символів поточного ключа Gemini (`git log --all -p -S`) — **0 рядків** ([traces/secrets-2-key.txt](traces/secrets-2-key.txt), порожній); (3) не знадобилась, бо (2) нічого не знайшла |
| Вимикач без деплою | [src/flags.ts](../../src/flags.ts): `flags.json` з гілки [`flags`](https://github.com/VitaliySysak/AI-engineering/tree/flags) читається на кожен запит; недосяжне сховище або файл не за схемою = вимкнено. Зміна — `npx tsx scripts/flags/set-flags.ts enabled=false` (коміт у гілку `flags`, Production не передеплоюється). **Перевірено на Production:** після `enabled=false` — `/api/ready` 503 `enabled:false`, `/api/multimodal` 503 «Функцію тимчасово вимкнено адміністратором», `/api/speak` 503; після `enabled=true` — знову 200 ([traces/hardening-production.txt](traces/hardening-production.txt)) |
| `/api/health` і `/api/ready` без моделі | `/api/health` — «процес живий» ([app/api/health/route.ts](../../app/api/health/route.ts)); `/api/ready` — ключ, сховище прапорців, вимикач, обидві стелі й версія `VERCEL_GIT_COMMIT_SHA` ([app/api/ready/route.ts](../../app/api/ready/route.ts)); тест перевіряє, що `/api/ready` робить рівно один `fetch` — до сховища прапорців ([tests/ready.test.ts](../../tests/ready.test.ts)) |
| Стеля витрат на рівні застосунку — спрацювала | [src/budget.ts](../../src/budget.ts): перевірка `canSpendTokens` до виклику, облік `spendTokens(totalUsage)` після; межа `dailyTokenCeiling` — з тих самих прапорців. **Перевірено на Production без деплою** ([traces/hardening-budget.txt](traces/hardening-budget.txt)): стелю знижено до 1500 токенів комітом у `flags`; виклики #1 і #2 — 200 (по 1183 токени, бо перевірка йде *до* виклику й 1183 < 1500), #3 — **429 `budget`** «витрачено 2366 токенів із 1500»; стелю повернено до 200 000 (`0ff876a`). Тим часом `/api/ready` показав `tokenBudget: true` — запит потрапив на інший інстанс, що й підтверджує обмеження нижче |
| Правило обмеження частоти (шар 1) | Vercel Firewall → Custom Rule **`lab4-api-rate`** (створено 2026-11-30): `Request Path` starts with `/api/` · Rate Limit Fixed Window **60 с / 20 запитів**, ключ — IP · дія **Too Many Requests (429)**; знімок — [hardening-rate-rule.png](hardening-rate-rule.png). **Перевірено на Production** ([traces/hardening-rate.txt](traces/hardening-rate.txt)): 25 послідовних `GET /api/health` за 8 с — #1–#20 → 200, #21–#25 → **429**; `GET /` (поза `/api/`) → 200. Відмова відбувається на краю мережі, до функції — модель і бюджет не витрачаються. До створення правила Custom Rules було 0 ([hardening-firewall.png](hardening-firewall.png), 2026-11-29) |
| Лічильник у коді (шар 2) | ті самі добові лічильники токенів і аудіовикликів у [src/budget.ts](../../src/budget.ts) — з обмеженням, описаним нижче |
| Захист доступу | Preview — Vercel Authentication (без входу 302 на логін, перевірено 2026-11-29 на `ai-lab1-7haycyf4p-…`); Production відкритий, бо брама подання вимагає, щоб посилання відкривалося у викладача. Від зловживань Production закривають правило частоти, вимикач і стеля. Знімок налаштування — [hardening-protection.png](hardening-protection.png): Vercel Authentication «Require Log In» увімкнено, режим **Standard Protection** (усі деплої, крім продакшн-домену); Password Protection — лише на Pro, вимкнено |

### Затримка вимикача — властивість сховища

Перший спосіб обходу кешу (`?ts=<час>` у URL) не спрацював: CDN `raw.githubusercontent.com` кешує файл до 300 с незалежно від
параметра. На Production прапорець дійшов за **167 с** (`enabled=false`) і **300 с** (`enabled=true`) після коміту. Для вимикача
«без деплою» це прийнятно (деплой на Hobby теж займає хвилини й може впасти), але вимикач не миттєвий — це записано тут, а не
сховано. Миттєвий вимикач потребує сховища без CDN (Vercel Edge Config), яке треба окремо створити в обліковому записі.

### Стеля: чесне обмеження шару 2

Лічильник витрат живе в памʼяті інстанса функції: різні інстанси (і холодний старт) мають різні лічильники. Тобто це стеля
«на інстанс», і курс прямо називає це пасткою. Глобальний лічильник потребує сховища із записом (Upstash Redis / Vercel KV),
якого в проєкті немає. Тому **справжньою жорсткою стелею** лишається квота безкоштовного рівня Gemini (429, після неї нічого
не списується — рахунку немає), а стеля застосунку обмежує один «гарячий» інстанс і дає явну відмову 429 `budget` замість
мовчазного вичерпання квоти.

## Рішення щодо даних — проєктне

Умови безкоштовного рівня Gemini API: «Do not submit sensitive, confidential, or personal information to the Unpaid Services»,
а вхід і вихід можуть читати люди-рецензенти. Тому **продакшн за нуль доларів — продакшн без персональних даних**: сторінка
`/multimodal` попереджає про це над полем завантаження; еталонний набір кроку 05 — лише згенеровані автором файли з вигаданим
текстом; у трасах немає вмісту (`recordInputs/recordOutputs: false`); памʼять харнеса відхиляє адреси пошти й ключі до запису.
Якщо застосунку колись знадобляться персональні дані — це перехід на платний рівень, а не налаштування.
