# FOOTLY — Production Migration Runbook — 20261223 (`sync_runs` / `sync_run_items`)

Stage 3.0.6: подготовка второй Production-миграции.

Миграция `20261222_extend_player_statistics.sql` уже применена и проверена (checks 1–11 = PASS, 99 OVERALL = PASS; 58 исходных строк, backup 58 строк, 33 колонки). Повторно применять `20261222` **не нужно**.

## 1. Файлы и контрольные суммы

Применяется только:

```text
backend/database/migrations/20261223_sync_runs_and_items.sql
```

SHA-256 миграции:

```text
93663F4B50BC573B0D55013926E2C1B0FD25A6889EF587B1D2C400FAE0D4843B
```

Read-only preflight (выполняется до миграции):

```text
backend/database/migrations/verification/preflight_20261223_sync_runs_and_items.sql
```

SHA-256 preflight:

```text
354D6DD8D3D8D5150FE72875F63A307E056BAE229BDE96FAB5AED551D16CF7C8
```

Read-only verification (выполняется после миграции):

```text
backend/database/migrations/verification/verify_20261223_sync_runs_and_items.sql
```

SHA-256 verification:

```text
9C6347B9DEF5FFC608C64DB625D9F6F6F16DC58F3FFCA5A6887BCD5AED030A0A
```

Перед выполнением убедиться, что SHA-256 файлов совпадают с указанными. Не изменять исходную миграцию и не смешивать её с другими SQL-файлами.

## 2. Текущее состояние Production по результатам read-only аудита

На момент подготовки runbook в Production подтверждено read-only проверками:

- `20261222` применена: `player_season_stats` — 33 колонки, 58 строк, `player_season_stats_backup_20261222_stats` — 58 строк.
- `sync_runs`, `sync_run_items`, `sync_run_items_id_seq`, индексы `idx_sync_runs_lookup`, `idx_sync_run_items_run_status`, PK/UNIQUE-индексы и constraint-имена миграции **отсутствуют**.
- Конфликтов по именам таблиц, типов, последовательностей, индексов и constraints в `public` нет.
- PostgreSQL: `17.12` (номер `170012`).
- Read-only preflight, выполненный в рамках подготовки, вернул **6/6 PASS + OVERALL PASS**.
- Текущие default privileges для таблиц, создаваемых ролью `postgres`, не дают `anon`/`authenticated` прав `SELECT/INSERT/UPDATE/DELETE` (ACL содержит только `Dxtm`). Для `supabase_admin` default ACL шире, поэтому миграцию нужно выполнять именно от ожидаемой роли `postgres` через Supabase SQL Editor.

## 3. Предварительные условия

Перед началом:

- [ ] Есть отдельное подтверждение на изменение Production DB и окно выполнения.
- [ ] Открыт правильный Production-проект Supabase.
- [ ] Нет активных `seed`, sync или импорта, которые пишут в БД.
- [ ] `20261222` уже успешно применена и её verification завершён с `OVERALL = PASS`; повторно её не запускать.
- [ ] Новый backend-код, использующий sync tracking, ещё не выполняет реальную синхронизацию до успешного завершения этой миграции. Код проверки схемы `verifySyncTrackingSchema()` до применения миграции должен безопасно падать с ошибкой, а не писать данные.
- [ ] Известно, что миграция только создаёт новые таблицы, sequence и индексы; существующие таблицы и данные не изменяются.
- [ ] Не удаляются и не изменяются существующие backup-таблицы `player_season_stats_backup_20261214_api`, `player_season_stats_backup_20261215`, `player_season_stats_backup_20261222_stats`.
- [ ] SHA-256 файла миграции совпадает с указанным в разделе 1.

## 4. Шаг 1 — read-only preflight до миграции

Открыть новый запрос в Supabase SQL Editor и выполнить файл:

```text
backend/database/migrations/verification/preflight_20261223_sync_runs_and_items.sql
```

Это один read-only `SELECT`. Ожидается 7 строк результата (`1`–`6` и `99 OVERALL`):

| № | Проверка | Ожидаемый результат |
|---:|---|---|
| 1 | Роль выполнения — `postgres`, есть `CREATE` на `public` | `current_role=postgres`, `create_privilege=true`, `PASS` |
| 2 | Целевые таблицы/sequence/индексы отсутствуют | `conflicts=0`, `PASS` |
| 3 | Целевые имена типов свободны | `conflicts=0`, `PASS` |
| 4 | Целевые имена constraints свободны | `conflicts=0`, `PASS` |
| 5 | Baseline `20261222` цел | `33` колонки, `58` строк, backup `58`, `PASS` |
| 6 | Версия PostgreSQL >= 12 | `17.12` (`170012`), `PASS` |
| 99 | `OVERALL` | `6/6 preflight checks passed`, `PASS` |

**Если любой пункт `FAIL` или запрос вернул SQL-ошибку — миграцию не применять.** Особенно важно: если найдены существующие объекты `sync_runs`/`sync_run_items`/индексы/sequence, это может означать предыдущую попытку или ручное создание; `CREATE TABLE IF NOT EXISTS` не исправит неполную структуру, поэтому сначала нужно выяснить состояние read-only и согласовать дальнейшие действия.

## 5. Шаг 2 — ручное применение миграции через Supabase SQL Editor

1. Открыть Production-проект в Supabase Dashboard.
2. Перейти в **SQL Editor** и создать новый запрос.
3. Вставить **полное содержимое** файла:

   ```text
   backend/database/migrations/20261223_sync_runs_and_items.sql
   ```

4. Не разбивать файл на отдельные запуски. Не добавлять к нему preflight/verification SQL и любые другие statements. Файл содержит `BEGIN;` и `COMMIT;` и должен выполниться **целиком в одной транзакции**.
5. Убедиться, что SQL Editor выполняет запрос от роли `postgres` (см. preflight check 1).
6. Выполнить запрос **один раз** (Run).
7. Ожидаемый результат: сообщение об успешном выполнении без возвращаемых строк (DDL-only). Это нормально.
8. Сразу перейти к шагу 3 — verification SQL.

### Что создаёт миграция

- `sync_runs`: 13 колонок, PK `sync_runs_pkey` на `id`, 4 CHECK-ограничения, индекс `idx_sync_runs_lookup`.
- `sync_run_items`: 19 колонок, PK `sync_run_items_pkey` на `id`, BIGSERIAL `sync_run_items_id_seq`, FK `sync_run_items_run_id_fkey` на `sync_runs(id)` с `ON DELETE CASCADE ON UPDATE CASCADE`, 2 UNIQUE-ограничения, 5 CHECK-ограничений, индекс `idx_sync_run_items_run_status`.
- Defaults: `status = 'pending'`, счётчики `= 0`, `entity_ids = '[]'::jsonb`, `started_at`/`updated_at = now()`, `id = nextval('sync_run_items_id_seq')`.
- Новые таблицы создаются пустыми; существующие football-таблицы не изменяются.
- В миграции нет `INSERT/UPDATE/DELETE/TRUNCATE/DROP` существующих объектов.

## 6. Действия при SQL-ошибке, неизвестном COMMIT и частичном выполнении

- **Не запускать миграцию повторно вслепую.**
- Зафиксировать полный текст ошибки, время и позицию.
- Файл обёрнут в `BEGIN; ... COMMIT;`, а PostgreSQL поддерживает transactional DDL: при ошибке до `COMMIT` все объекты миграции должны быть откачены.
- Проверить фактическое состояние **только read-only** запросами:
  - повторно выполнить preflight SQL: если снова все 6 проверок `PASS` (объекты отсутствуют), значит изменений схемы нет;
  - выполнить read-only запрос к `pg_class`/`information_schema`/`pg_constraint`/`pg_indexes` для проверки наличия `sync_runs`, `sync_run_items`, `sync_run_items_id_seq`, индексов и constraints.
- Если SQL Editor/соединение оборвалось и неизвестно, был ли выполнен `COMMIT`, считать состояние **неизвестным**: не выполнять DDL/DML и не повторять миграцию до read-only проверки. Если обе таблицы и все объекты присутствуют — выполнить verification SQL; если объектов нет — оформить инцидент и согласовать повторный запуск; если структура неполная/неожиданная — остановиться и эскалировать.
- **Не «дочинять» таблицы вручную** и не удалять существующие объекты/данные. При частичном/неожиданном состоянии нужен отдельный согласованный план исправления.
- Не удалять существующие backup-таблицы и не изменять существующие данные.

## 7. Шаг 3 — read-only verification после миграции

Открыть новый запрос в Supabase SQL Editor и выполнить файл:

```text
backend/database/migrations/verification/verify_20261223_sync_runs_and_items.sql
```

Это один read-only `SELECT`; он возвращает 13 строк: проверки `1`–`12` и `99 OVERALL`.

| № | Проверка | Ожидаемый результат |
|---:|---|---|
| 1 | Обе таблицы существуют как ordinary tables в `public` | `tables_found=2/2`, `PASS` |
| 2 | `sync_runs`: ровно 13 колонок в ожидаемом порядке/наборе | `actual=13`, `missing=0`, `extra=0`, `PASS` |
| 3 | `sync_run_items`: ровно 19 колонок в ожидаемом порядке/наборе | `actual=19`, `missing=0`, `extra=0`, `PASS` |
| 4 | `sync_runs`: типы, nullable, defaults, порядок | `matched=13/13`, `PASS` |
| 5 | `sync_run_items`: типы, nullable, defaults, порядок | `matched=19/19`, `PASS` |
| 6 | Sequence `sync_run_items_id_seq`: `bigint`, принадлежит `sync_run_items.id`, default использует `nextval` | все флаги `true`, `PASS` |
| 7 | PK constraints на обеих таблицах | `matched=2/2`, `PASS` |
| 8 | FK `run_id -> sync_runs(id)` с `ON DELETE/UPDATE CASCADE` | `matched=1/1`, `PASS` |
| 9 | UNIQUE `(run_id, sequence)` и `(run_id, item_key)` | `matched=2/2`, `PASS` |
| 10 | Все 9 CHECK-ограничений созданы, validated и содержат ожидаемые условия/статусы | `constraints=9/9`, `tokens=28/28`, `PASS` |
| 11 | Все 6 ожидаемых индексов валидны; определения lookup-индексов совпадают | `valid_indexes=6/6`, `lookup=true`, `run_status=true`, `PASS` |
| 12 | У `anon`/`authenticated` нет `SELECT/INSERT/UPDATE/DELETE` на новых таблицах | `tables_checked=2/2`, `anon_authenticated_dml=false`, `PASS` |
| 99 | `OVERALL` | `12/12 individual checks passed`, `PASS` |

### Критерий успешного завершения миграции

Миграция считается успешно применённой только при одновременном выполнении:

- SQL Editor сообщил об успешном выполнении всего файла `20261223_sync_runs_and_items.sql`;
- preflight до запуска был `6/6 PASS` и `OVERALL PASS`;
- verification выполнился без SQL-ошибки;
- проверки `1`–`12` имеют `verification_status = 'PASS'`;
- строка `99 OVERALL` имеет `verification_status = 'PASS'`.

### Действия при расхождениях

- **Остановиться.** Не деплоить sync-код, не запускать sync/seed/импорт.
- Не удалять/не изменять таблицы, индексы, constraints или данные в Production вручную.
- Сохранить полный вывод verification (скриншот/экспорт), время, оператора и текст ошибки.
- Передать на анализ. Если проверка 12 (`anon`/`authenticated` privileges) не прошла, не продолжать эксплуатацию sync до отдельного согласованного исправления прав/RLS.
- Rollback/удаление объектов выполнять только по отдельному согласованному плану; при успешной миграции таблицы ещё пусты, но автоматическое удаление не предусмотрено.

## 8. Фиксация факта применения

После получения `OVERALL = PASS` зафиксировать в рабочем журнале/тикете (без создания дополнительных таблиц в БД, если это не согласовано отдельно):

- окружение и идентификатор Production-проекта Supabase;
- дату и время выполнения в UTC;
- оператора/исполнителя;
- имя файла миграции и SHA-256;
- подтверждение совпадения SHA-256 preflight и verification;
- результат preflight: `6/6 PASS`, `OVERALL PASS`;
- способ выполнения: Supabase SQL Editor, один запуск целиком в одной транзакции;
- результат выполнения миграции;
- результат verification: `1`–`12 = PASS`, `99 OVERALL = PASS`, `12/12`;
- сведения о владельце, ACL и RLS новых таблиц из check 12;
- подтверждение, что `20261222` не переприменялась, существующие backup-таблицы не удалялись;
- приложенный экспорт/скриншот preflight и verification.

Не считать факт применения подтверждённым только по сообщению SQL Editor без успешного verification SQL.

## 9. Backend-совместимость и gate для деплоя

- `syncRunService.ts`, `syncBatchRunner.ts`, CLI `syncApiFootball.ts`/`syncPitchApi.ts` и `verifySyncTrackingSchema()` ожидают именно эту структуру таблиц, статусов, JSONB-полей и constraints.
- До успешного применения `20261223` и verification `OVERALL = PASS` нельзя запускать реальный sync с tracking или деплоить backend-код, который его использует. `verifySyncTrackingSchema()` должен завершаться ошибкой до миграции — это штатный fail-closed.
- Миграция `20261223` не заменяет `20261222` и не требует её повторного применения. `seed` и реальный импорт в этом runbook не запускаются.
- После успешной миграции и verification можно отдельно переходить к контролируемому деплою/первому sync; таблицы `sync_runs`/`sync_run_items` на момент проверки пусты.
- Внутренний `syncTracking: false` используется только для изолированных legacy mock-скриптов и не является production-путём.

## 10. Остаточные риски и замечания

1. **RLS новых таблиц:** миграция не включает RLS на `sync_runs` и `sync_run_items`. При выполнении от `postgres` default ACL не даёт `anon`/`authenticated` прав DML (проверяется check 12), но при выполнении от другой роли возможны широкие права. Поэтому preflight требует роль `postgres`, а check 12 проверяет отсутствие DML-прав у `anon`/`authenticated`. Включение RLS — отдельное возможное усиление после согласования, не часть текущей миграции.
2. **Идемпотентность при частичном/чужом состоянии:** `CREATE TABLE IF NOT EXISTS` и `CREATE INDEX IF NOT EXISTS` защищают повторный запуск после успешной миграции, но если объекты с такими именами уже существуют с неполной структурой, миграция не добавит отсутствующие constraints/колонки. Preflight до запуска обязателен.
3. **FK `ON DELETE CASCADE`:** удаление записи `sync_runs` удаляет связанные `sync_run_items`. Это заложено миграцией; backend в обычной работе записи не удаляет.
4. **Семантика статусов:** `completed_with_errors` разрешён CHECK для `sync_runs`, но текущий runner его не выставляет; `sync_runs.error_message` не заполняется runner-ом (ошибки хранятся в items). Это ограничения кода, не схемы; на миграцию не влияют.
5. **Конкурентный resume:** в коде нет отдельной распределённой блокировки от одновременного resume одного run; это остаточный риск приложения, не блокер миграции.
6. **Объём DDL:** создаются только новые таблицы/индексы/sequence; существующие таблицы не блокируются и не изменяются.

## 11. Границы Stage 3.0.6

В рамках подготовки этого runbook:

- миграция не применялась;
- DDL/DML в Production не выполнялись (использовались только read-only SELECT в `BEGIN TRANSACTION READ ONLY`);
- `seed` и sync не запускались;
- `.env` и Supabase Storage не изменялись;
- deploy, push и commit не выполнялись;
- исходные миграции `20261222` и `20261223` не изменялись.
