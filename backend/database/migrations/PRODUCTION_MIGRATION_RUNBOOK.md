# FOOTLY — Production Migration Runbook

Stage 3.0.5: подготовка ручного применения миграции статистики игроков.

## 1. Область применения

Применяется **только** файл:

```text
backend/database/migrations/20261222_extend_player_statistics.sql
```

SHA-256 исходного файла на момент подготовки runbook:

```text
E45649E391B3E46A84A489898A6995FEF0C92C3F52B0EA3588D0A10E0FB08F1C
```

Миграция `backend/database/migrations/20261223_sync_runs_and_items.sql` в этот runbook **не входит** и должна применяться отдельно после успешного завершения `20261222`.

> **Критично:** новый backend-код, `seed.ts` и player statistics endpoint уже зависят от новых колонок `player_season_stats`. Нельзя деплоить или запускать этот backend-код, выполнять `seed` или sync до успешного применения `20261222` и получения `OVERALL = PASS` по verification SQL. Sync tracking дополнительно требует отдельной миграции `20261223`.

Миграция не запускается автоматически из приложения, seed или sync. Выполнение — только вручную, после отдельного подтверждения Production-изменения.

## 2. Предварительные условия

Перед началом применения убедиться:

- [ ] Есть явное подтверждение на изменение Production DB и окно выполнения.
- [ ] Работа идёт с правильным Supabase-проектом Production.
- [ ] Нет активных `seed`, sync, импорта или иных записей в `player_season_stats` на время выполнения DDL.
- [ ] Новый backend с зависимостями от новых колонок ещё не задеплоен и не запущен.
- [ ] Файл миграции не изменялся; SHA-256 совпадает с указанным выше.
- [ ] В SQL Editor будет вставлено **полное содержимое** файла миграции без разбиения на части.
- [ ] Существующие backup-таблицы `player_season_stats_backup_20261214_api` и `player_season_stats_backup_20261215` не удаляются и не изменяются.

### Read-only проверка перед применением

Выполнить в Supabase SQL Editor отдельным запросом:

```sql
SELECT
  (SELECT count(*)::int
   FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'player_season_stats') AS current_column_count,
  (SELECT count(*)::int FROM public.player_season_stats) AS current_row_count,
  to_regclass('public.player_season_stats_backup_20261222_stats') IS NULL AS backup_20261222_absent,
  (SELECT count(*)::int
   FROM information_schema.columns
   WHERE table_schema = 'public'
     AND table_name = 'player_season_stats_backup_20261222_stats') AS backup_column_count;
```

Ожидаемое исходное состояние на момент аудита:

- `current_column_count = 10`;
- `current_row_count = 58`;
- `backup_20261222_absent = true`;
- `backup_column_count = 0`.

Если `current_row_count` отличается от 58, **остановиться**: verification SQL рассчитан на 58 исходных строк; необходимо заново согласовать baseline и только затем применять миграцию. Если `backup_20261222_absent = false`, это означает, что backup-таблица с таким именем уже существует — не запускать миграцию до выяснения её происхождения и состояния.

## 3. Рекомендуемый способ применения — Supabase SQL Editor

1. Открыть нужный проект Production в Supabase Dashboard.
2. Перейти в **SQL Editor** и создать новый запрос.
3. Скопировать в редактор **полное содержимое** файла:

   ```text
   backend/database/migrations/20261222_extend_player_statistics.sql
   ```

4. Не разбивать файл на отдельные запуски и не добавлять к нему verification SQL или другие statements. Файл уже содержит `BEGIN;` в начале и `COMMIT;` в конце и должен выполниться **целиком в одной транзакции**.
5. Выполнить запрос один раз (Run).
6. Ожидаемый результат DDL-скрипта: сообщение об успешном выполнении без строк результата (например, «Success. No rows returned»). Это нормально: миграция только меняет схему.
7. Сразу перейти к разделу 4 — выполнить verification SQL.

### Действия при SQL-ошибке

- **Не запускать миграцию повторно вслепую.**
- Зафиксировать полный текст ошибки и позицию, на которой она возникла.
- Файл использует PostgreSQL transactional DDL и явную транзакцию `BEGIN; ... COMMIT;`: при ошибке до `COMMIT` все изменения этой миграции должны быть откачены, включая создание backup-таблицы.
- Проверить фактическое состояние read-only запросом из раздела 2 (адаптировав ожидания под ошибку):
  - если снова `current_column_count = 10`, `backup_20261222_absent = true`, то изменений схемы нет; причину ошибки нужно устранить и согласовать повторный запуск;
  - если состояние не совпадает с исходным или нет уверенности, был ли выполнен `COMMIT` (например, обрыв соединения/таймаут SQL Editor), считать состояние **неизвестным**: не выполнять DDL/DML, не делать повторный запуск и не пытаться «дочинить» схему вручную; эскалировать и проверить read-only схему и backup-таблицу.
- Не удалять существующие backup-таблицы и не изменять данные `player_season_stats`.

## 4. Порядок выполнения verification SQL

После сообщения об успешном применении миграции:

1. Открыть новый запрос в Supabase SQL Editor.
2. Вставить полное содержимое файла:

   ```text
   backend/database/migrations/verification/verify_20261222_player_statistics.sql
   ```

   SHA-256 verification-файла на момент подготовки runbook:

   ```text
   B35DE5B9065CB22303DB7D5C77D564E29B7279CE01E258DD021EEBC20A3CE51E
   ```

3. Выполнить запрос. Это один read-only `SELECT`; он не изменяет БД.
4. Убедиться, что результат содержит строки проверок `1`–`11` и итоговую строку `99 OVERALL`.
5. Проверить каждую строку и итог:

| № | Проверка | Успешное значение |
|---:|---|---|
| 1 | Все 33 колонки: точный набор | `actual=33, missing=0, extra=0`, `PASS` |
| 2 | Количество исходных записей | `current_rows=58, expected=58`, `PASS` |
| 3 | Backup-таблица существует | `backup_table_exists=true`, `PASS` |
| 4 | Количество записей в backup | `backup_rows=58, expected=58`, `PASS` |
| 5 | Двусторонний `EXCEPT` по 10 старым колонкам | `current_only_rows=0, backup_only_rows=0`, `PASS` |
| 6 | Нет потерянных/дополнительных строк, дублей и NULL-ключей | все счётчики `0`, строки совпадают, `PASS` |
| 7 | PK, FK и 8 старых CHECK | `old_checks_matched=8/8, pk=true, fk=true`, `PASS` |
| 8 | 4 новых CHECK | `present_and_validated=4/4`, все флаги `true`, `PASS` |
| 9 | Partial index | `partial_index_valid=true`, `PASS` |
| 10 | Типы и nullable 23 новых колонок | `matched=23/23`, `PASS` |
| 11 | Старые 10 колонок не изменились по порядку/типам/nullable/default | `matched=10/10`, `PASS` |
| 99 | Итог | `11/11 individual checks passed`, `PASS` |

### Критерий успешного завершения миграции

Миграция считается успешно применённой только если одновременно выполнено всё:

- SQL Editor сообщил об успешном выполнении файла `20261222_extend_player_statistics.sql`;
- verification SQL выполнился **без SQL-ошибки**;
- все проверки `1`–`11` имеют `verification_status = 'PASS'`;
- строка `99 OVERALL` имеет `verification_status = 'PASS'`;
- количество исходных строк и строк в backup равно `58`;
- двусторонний `EXCEPT` по всем старым колонкам вернул `0` в обе стороны.

### Действия при обнаружении расхождений

- **Остановиться.** Не применять `20261223`, не деплоить новый backend, не запускать `seed` и sync.
- Не удалять backup-таблицу и не пытаться исправлять данные вручную в Production.
- Сохранить полный вывод verification SQL (скриншот/экспорт/копию текста), время выполнения и текст ошибки, если она была.
- Передать результат на анализ. Если backup отсутствует, содержит меньше/больше строк или отличается по данным — не продолжать; возможное восстановление/rollback выполняется только по отдельному согласованному плану с использованием backup и rollback-заметок миграции.
- При ошибке самого verification SQL (например, неожиданная структура backup-таблицы) также считать проверку проваленной и эскалировать, не повторяя миграцию автоматически.

## 5. Фиксация факта применения миграции

После успешного завершения и получения `OVERALL = PASS` зафиксировать в рабочем журнале/тикете изменения (без создания дополнительных таблиц в БД, если это не согласовано отдельно):

- окружение и идентификатор Supabase-проекта;
- дата и время выполнения в UTC;
- оператор/исполнитель;
- имя файла миграции `20261222_extend_player_statistics.sql` и его SHA-256;
- способ выполнения: Supabase SQL Editor, один запуск целиком в одной транзакции;
- результат выполнения SQL Editor;
- результат verification SQL: все строки `1`–`11 = PASS`, `99 OVERALL = PASS`;
- число исходных строк (`58`) и строк в backup (`58`);
- имя созданной backup-таблицы `player_season_stats_backup_20261222_stats`;
- подтверждение, что существующие backup-таблицы не удалялись;
- приложенный экспорт/скриншот результата verification SQL;
- отдельная отметка, что миграция `20261223` ещё не применялась (если это так).

Не считать факт применения подтверждённым только по сообщению SQL Editor без успешного результата verification SQL.

## 6. RLS для новой backup-таблицы — отдельная рекомендация

По результатам Stage 3.0.4 (read-only аудит Production):

- существующие backup-таблицы `player_season_stats_backup_20261214_api` и `player_season_stats_backup_20261215` имеют включённый RLS и не имеют политик;
- текущие default privileges в `public` не дают ролям `anon`/`authenticated` право `SELECT` на новые таблицы, поэтому прямой доступ через PostgREST по умолчанию отсутствует;
- исходная миграция `20261222` **не включает RLS** для новой таблицы `player_season_stats_backup_20261222_stats`, поэтому после применения она унаследует `relrowsecurity = false`.

**В исходную миграцию RLS-изменения не добавлялись.** Это отдельная рекомендация по усилению безопасности, которую нужно выполнять только после успешной миграции и verification, в отдельном согласованном изменении.

1. Сначала выполнить read-only проверку текущего состояния и прав:

```sql
SELECT
  c.relname,
  pg_get_userbyid(c.relowner) AS owner,
  c.relrowsecurity AS rls_enabled,
  c.relacl::text AS acl
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public'
  AND c.relname IN (
    'player_season_stats_backup_20261222_stats',
    'player_season_stats_backup_20261214_api',
    'player_season_stats_backup_20261215'
  )
ORDER BY c.relname;
```

2. Если после согласования принято решение включить RLS для новой backup-таблицы, выполнить отдельно (не в составе `20261222` и не в этом этапе):

```sql
ALTER TABLE public.player_season_stats_backup_20261222_stats
  ENABLE ROW LEVEL SECURITY;
```

Примечания:

- Без RLS-политик таблица с включённым RLS доступна только владельцу/BYPASSRLS-ролям; backend не читает backup-таблицу в обычной работе.
- Не удалять существующие backup-таблицы `player_season_stats_backup_20261214_api` и `player_season_stats_backup_20261215`.
- Не выполнять RLS-изменение одновременно с миграцией; сначала успешная миграция и verification, затем отдельное согласование.

## 7. Что делать после успешного применения `20261222`

- Можно считать схему `player_season_stats` готовой для нового backend-кода и `seed.ts`, но только после отдельного решения о деплое/запуске.
- Синхронизация с tracking (`sync_runs`, `sync_run_items`) остаётся заблокированной до отдельного применения и проверки миграции `20261223_sync_runs_and_items.sql`.
- `seed` и реальный импорт в этом runbook не запускаются.
- Не выполнять `deploy`, `push`, изменение `.env` или Supabase Storage в рамках данного runbook.
