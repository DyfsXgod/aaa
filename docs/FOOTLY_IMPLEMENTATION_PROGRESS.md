# FOOTLY implementation progress

Работа продолжена поверх незакоммиченных изменений OpenCode. Ни один секрет не читался/не выводился; production Supabase/PostgreSQL не подключались, миграции и sync-команды не запускались. Git commit/push/reset/clean не выполнялись.

## Этап 1 — сверка и сохранение существующей реализации

- Подтверждены исходные словари RU/EN/ES/PT/FR, i18next с localStorage, LanguageSwitcher, AuthContext/Supabase client, JWT middleware, `/api/me`, SQL-миграция пользовательских таблиц, локальное избранное и API-клиент пользователя.
- Сохранены все уже имеющиеся незакоммиченные изменения OpenCode и предыдущего аудита.
- Обнаруженные mojibake строки в RU/ES/PT/FR восстановлены как UTF-8; исправлены отображаемые названия языков. В словарях `favorites.add/remove` уже были.

## Этап 2 — локализация (продолжение)

- `SearchPalette`: быстрые ссылки, группы сущностей, пустое состояние, клавиатурные подсказки, placeholder и aria-label используют i18n.
- `MatchesPage`: заголовок, описание, фильтры, расписание, пустое состояние и live CTA используют словари; Today/Tomorrow представлены локальными ключами.
- `PlayersPage`: заголовки, карточки лидеров, фильтры позиции/лиги, таблица, пустое состояние, статистические подписи и подписи доступности переведены через словари.
- `TeamsPage`, `LeaguesPage`, `FavoritesPage`, `NotFoundPage` подключены к соответствующим словарям для основного пользовательского контента.
- `MatchDetailPage` и `LivePage`: кнопки сохранения матча переведены.
- `LeagueCard`: подписи количества клубов и действия переведены.
- RU/ES/PT/FR словари восстановлены из повреждённого mojibake состояния; добавлены ключи Today/Tomorrow, SearchPalette и сообщения сохранения профиля.
- Общая функция `formatNumber` уже использует Intl locale; добавлены `formatDate` и `formatTime` в `src/lib/utils.ts`.

**Осталось по локализации:** главная, большая часть Live/MatchDetail, LeagueDetail, TeamDetail, PlayerDetail и Analytics всё ещё содержит английский текст; необходим инвентаризационный проход по JSX и проверка полноты ключей всех локалей. Данные турниров/команд/игроков (названия стран, описания, имена) являются доменными данными и пока не локализуются.

## Этап 3 — пользователи и избранное

- Существующая регистрация, вход, reset email и Supabase auth session сохранены.
- Исправлены backend params `/api/me/favorites/:type/:id` через общий `getRequiredParam`; сервер продолжает получать user id из проверенного JWT `sub`.
- Исправлено локальное `clearAll`: очищает серверный набор merge endpoint-ом (который сейчас union-only — см. ниже), добавлена защита от устаревшего ответа при смене auth пользователя.
- Account page теперь загружает профиль (username/language), сохраняет выбор языка на сервере и показывает локализованную ошибку при сбое сохранения.
- Локальное избранное без входа продолжает храниться в localStorage.

**Осталось по пользователям:** текущий merge endpoint только добавляет элементы и не может удалять удалённые избранные; `clearAll` поэтому не удалит remote rows. Требуется отдельный авторизованный clear/sync replace endpoint или транзакционный reconcile endpoint. Также надо завершить feedback ошибок auth (сейчас backend сообщения могут быть не локализованы), смену пароля по recovery callback, загрузку/редактирование username с UI подтверждением, а также проверить фактический RLS и миграцию только на локальном/тестовом Supabase после получения конфигурации. Production не трогался.

## Этап 4 — мобильная адаптация

- Таблица standings (`StandingTable`) обёрнута в `overflow-x-auto`, с колонками формы, скрываемыми на узком экране.
- Таблица игроков в `PlayersPage` имеет локальный горизонтальный скролл.
- Полосы выбора даты и вкладок лиги используют внутренний `overflow-x-auto`.
- Основные каталожные/избранное сетки используют адаптивные grid breakpoints.

**Осталось по мобильности:** полный визуальный прогон всех экранов на узком viewport не выполнен. Особенно проверить MatchDetail/Analytics charts и hero, длинные переводы, profile/search overlays и отсутствие `scrollWidth > viewportWidth`.

## Проверки

- Frontend `npm.cmd run typecheck`: успешно.
- Backend `npm.cmd run typecheck --prefix backend`: успешно.
- Frontend production build: успешно во временный каталог вне проекта; исходный `dist` не перезаписывался. Vite сообщает о JS chunk ~1.34 MB до gzip.
- Backend `npm.cmd run build --prefix backend`: успешно.
- Ранее локальное приложение/браузер, реальные API, Supabase, PostgreSQL и provider данные не запускались.
- Исправленные файлы текущей сессии: `src/components/layout/SearchPalette.tsx`, `src/components/layout/TopBar.tsx`, `src/components/layout/LanguageSwitcher.tsx`, `src/components/leagues/LeagueCard.tsx`, `src/context/FavoritesContext.tsx`, `src/pages/MatchesPage.tsx`, `src/pages/PlayersPage.tsx`, `src/pages/TeamsPage.tsx`, `src/pages/LeaguesPage.tsx`, `src/pages/FavoritesPage.tsx`, `src/pages/NotFoundPage.tsx`, `src/pages/MatchDetailPage.tsx`, `src/pages/LivePage.tsx`, `src/pages/AccountPage.tsx`, `src/lib/utils.ts`, `src/i18n/index.ts`, `src/i18n/locales/{ru,en,es,pt,fr}.ts`, `backend/src/routes/me.ts`.

## Следующий порядок работ

1. Завершить переводы больших страниц (Home, Live, match/league/team/player details, Analytics), вынести тексты в словари всех пяти языков и проверить fallback-key.
2. Разделить Favorites merge-add и authoritative sync/clear для корректного удаления удалённых записей; покрыть auth/favorites маршруты локальными mock/integration проверками.
3. Полный мобильный прогон по ширинам 320/375/768 px, исправить вычисленные overflow.
4. Проверить бизнес-логику локально с моками; при предоставлении отдельной тестовой Supabase конфигурации проверить JWT, RLS, reset callback и межустройственную синхронизацию. Production миграции не выполнять без явного разрешения.

## Этап 5 — полноценный адаптивный аудит

### Визуальная и автоматизированная проверка

- Проверены 15 маршрутов (главная, расписание, Match Detail, каталог/деталь лиги, каталог/деталь команды, каталог/деталь игрока, Live, Analytics, Favorites, Login, Signup, Account) на ширинах 320, 360, 375, 390, 430, 768, 1024, 1440 и 1920 px в локальном браузере.
- Для каждой комбинации измерялись `document.documentElement.scrollWidth` и `document.body.scrollWidth` относительно `innerWidth`; после исправлений переполнения документа не обнаружено.
- Визуально осмотрены Match Detail (320 px), каталог игроков (320 px), страница команды (320 px) и Login (320 px). Таблица игроков/таблицы standings остаются прокручиваемыми внутри локальных обёрток.

### Найдено и исправлено

- `src/components/layout/AppLayout.tsx`, `src/index.css`: добавлен `min-w-0` для основной области и маршрутного wrapper; grid items внутри страниц теперь могут сжиматься по ширине. Это исправило min-content растяжение колонок на Match Detail, Team Detail, Live и карточных сетках без глобального `overflow-x:auto`.
- `src/components/layout/TopBar.tsx`: кнопка поиска теперь сжимается на tablet; live badge показывается начиная с `lg`, что устранило 3 px общего overflow при 768 px.
- `src/pages/AuthPage.tsx`: внутренний layout AuthShell переведён в колонку, уменьшены боковые отступы на маленьких экранах. До фикса Login на 320 px размещал логотип, текст и CTA в одной строке; проверено скриншотом после фикса.
- Таблицы уже имели внутренние scroll-контейнеры; глобальный horizontal scrolling на страницу не добавлялся.

### Проверки после исправлений

- Frontend `npm.cmd run typecheck`: успешно.
- Backend `npm.cmd run typecheck --prefix backend`: успешно.
- Frontend production build: успешно во временный output directory вне проекта; `dist` не тронут. Осталось предупреждение Vite о chunk ~1.34 MB.
- Backend `npm.cmd run build --prefix backend`: успешно.
- Supabase, PostgreSQL, `.env`, production и Git commit/push не затрагивались.

### Оставшиеся замечания

- Крупные переводы/длинные строки всех пяти локалей не прогонялись отдельным мультиязычным визуальным сценарием; ранее отмеченная локализация страниц остаётся отдельной задачей.
- Фактическое содержимое Account после входа не видно без настроенного Supabase session; его адаптивная структура проверена на уровне DOM/overflow, но не как authenticated user flow.
- Оставлен Vite bundle-size warning; он не вызывает горизонтального переполнения.

## Этап 6 — продолжение полной локализации (в работе)

- `HomePage.tsx`: все основные пользовательские заголовки, CTA, подписи счётчиков, блоки матчей и карточка недели подключены к существующим ключам `home`/`common`.
- `LivePage.tsx`: заголовок, фильтр, показатели, статистика, навигация и карточки подключены к переводам.
- `MatchDetailPage.tsx`: переведены состояние отсутствующего матча, кнопки, статистика, сравнение команд, события, блоки информации. Для абзаца предпросмотра добавлен `matchDetail.previewText` во все пять словарей.
- `LeagueDetailPage.tsx`: переведены вкладки, таблица, результаты, fixtures, показатели и легенда графика.
- `TeamDetailPage.tsx`, `PlayerDetailPage.tsx`, `AnalyticsPage.tsx`: переведены основные статические подписи, блоки профилей и показателей, названия серий графиков.
- `SearchPalette.tsx` и `LiveMatchCard.tsx`: переведены найденные подписи результатов поиска и карточек. В Sidebar убрано жёстко заданное имя демонстрационного пользователя.
- `formatMatchDateLabel` в `src/lib/utils.ts` переводит Today/Tomorrow и форматирует календарные даты демонстрационного сезона через `Intl.DateTimeFormat` для активного языка. Подключено к главной, расписанию, деталям матча/лиги/команды, `MatchCard`, `Scoreboard` и поиску. Общие `StatBar`, `StatTile`, `RatingRing` форматируют числа через активную локаль.
- Проверка структуры словарей: все пять файлов содержат по 521 ключу второго уровня, расхождений по ключам с `en` нет.
- Frontend `npm.cmd run typecheck` после изменений проходит; backend `npm.cmd run typecheck --prefix backend` проходит.
- Frontend `npm.cmd run build -- --outDir C:\Users\dyfs\AppData\Local\Temp\footly-frontend-i18n-check` проходит. Backend TypeScript emit во временный каталог также проходит. Существующий `dist` не записывался. Vite сообщает о крупном чанке ~1,34 MB.

**Локализация ещё не завершена.** Остались строки данных в карточках и графиках, динамические подписи поиска/матчей, некоторые даты и числа без locale-aware форматирования. Требуется проверить каждый маршрут на всех пяти языках и переключение/сохранение языка в браузере. До этого пользовательский этап PostgreSQL/Auth не начинался. Production Supabase, `.env`, `dist` и Git-состояние не изменялись в этом этапе.

**Браузерная проверка в этом запуске заблокирована:** новый Vite сервер запустился на `127.0.0.1:5183`, но встроенный браузер вернул `net::ERR_CONNECTION_TIMED_OUT`. Windows Opera была доступна, однако инструмент Computer Use не смог получить accessibility/screenshot state после ввода адреса. Проверочная вкладка закрыта, dev server остановлен. Утверждений о визуальной проверке локализации нет.

`git diff --check` обнаружил ранее существующий хвостовой пробел в `backend/database/schema.sql:252`; этот файл в текущем этапе не правился. Существующие незакоммиченные изменения, включая изменения в `dist`, сохранены.

## Этап 7 — завершение локализации и фактическая проверка

### Реализовано

- Убраны оставшиеся статические подписи в Scoreboard, TopBar, Sidebar, MatchRow, MatchCard, LiveMatchCard, SearchPalette, FormPills, списке игроков команды и интерфейсе авторизации. Исправлен ключ полного названия позиции игрока.
- Локализованы страны через `Intl.DisplayNames`, описания демонстрационных лиг, подробности событий матча, даты, числа и динамические подписи графиков/аналитики. Неизвестные строки внешнего футбольного API остаются в оригинальном виде, пока для них нет определённого словаря провайдера.
- Во всех пяти словарях добавлены недостающие ключи для динамических данных и сообщений авторизации; португальская терминология футбольных показателей выровнена. В Account локально выбранный язык имеет приоритет над сохранённым языком профиля.
- При смене языка обновляются `html[lang]` и заголовок документа. Меню языков использует `useReducedMotion` и отключает анимацию при соответствующей системной настройке.
- Заголовки секций складываются в колонку на узком экране; это устранило обнаруженное переполнение от длинных переводов на Home, Live, Leagues и Analytics при 320 px.

### Проверено

- RU, EN, ES, PT, FR: по 577 ключей в каждом словаре; отсутствующие, лишние и пустые значения — 0; несовпадения `{{placeholder}}` — 0; 455 статических вызовов `t('...')` ссылаются на существующие ключи.
- В локальном встроенном браузере пройдены все 18 типов маршрутов из `src/App.tsx` на каждом из пяти языков и ширинах 320, 768 и 1440 px: 270 загрузок. После исправления SectionHeader ни у одного сочетания не выявлено переполнения документа, видимого ключа вместо перевода или ошибки консоли. Проверялись `html[lang]` и заголовок документа. Визуально осмотрены мобильные Home и Match Detail; остальные сочетания проверены DOM/размерами, а не индивидуальными скриншотами.
- Переключение языка через UI проверено для всех пяти вариантов. На странице Matches выбранный фильтр Live сохранился после смены PT → FR, что подтверждает смену языка без перезагрузки/перемонтирования страницы. После `reload()` выбранный язык сохранялся для каждого из пяти вариантов.
- `npm.cmd run typecheck`, `npm.cmd run typecheck --prefix backend`, frontend production build и backend TypeScript emit завершились успешно. Сборки записаны только во временные каталоги `footly-frontend-i18n-final` и `footly-backend-i18n-final`; проектный `dist` не затронут. Vite по-прежнему предупреждает о чанке ~1,36 MB.

### Границы проверки и дальнейшая работа

- Страницы Login, Signup и Reset проверены в состоянии без настроенного Supabase Auth; авторизованное содержимое Account и ответы реального Supabase не проверялись. Полная runtime-проверка `prefers-reduced-motion` не проведена: поведение проверено по коду `LanguageSwitcher`.
- Неизвестные внешние названия/описания и сообщения провайдера не могут быть гарантированно переведены без реальных образцов данных. Для них применяется оригинальный текст как fallback.
- Следующий этап по запросу пользователя — аудит и реализация Auth/PostgreSQL после принятия результатов локализации. В этом этапе локализованы только сообщения Auth; логика регистрации и БД не разрабатывалась. Production Supabase, `.env`, `dist` и Git-состояние не изменялись.

## Этап 8 — пользовательская система, ЛК и синхронизация избранного

### Реализовано (код)

- **Auth UI/логика**: `AuthPage` — вход, регистрация с подтверждением email, повторная отправка/обработка `PASSWORD_RECOVERY` (форма нового пароля), запрос сброса; редирект подтверждённого email на `/login` → `/account`; обработка `loading`; все тексты и ошибки через ключи i18n RU/EN/ES/PT/FR.
- `AuthContext`: `updatePassword`, флаг `recovery`, `authenticated` в результате `signUp/signIn`, `emailRedirectTo`, маппинг ошибок Supabase (неверный пароль, существующий email, неподтверждённый email, слабый пароль, rate limit).
- **Личный кабинет** (`AccountPage`): загрузка профиля из `/api/me`, редактирование username и avatar URL с превью, выбор языка с сохранением на сервере, email, дата регистрации, счётчики избранного, очистка избранного, выход, состояния загрузки/ошибок. Аватар также отображается в `TopBar`.
- **Избранное**: `FavoritesContext` синхронизирует команды, матчи, игроков и лиги с `/api/me/favorites`: union-merge при первом входе, authoritative replace при очистке, refresh при возврате фокуса на вкладку (межустройственная синхронизация), отдельный owner-ключ в localStorage, чтобы избранное не перетекало между разными аккаунтами на одном браузере, защита от гонок (mutation sequence). Гости продолжают работать с localStorage.
- **UI избранного**: добавлены кнопки добавления/удаления игрока (`PlayerDetailPage`) и лиги (`LeagueDetailPage`); `FavoritesPage` показывает секции лиг и игроков с удалением.
- **Backend**: `replaceFavorites` (транзакционный reconcile) и `PUT /api/me/favorites`; `GET /api/me` создаёт профиль при первом обращении; `PATCH` обновляет `updated_at`; валидация типов, лимит 500 элементов; user id только из проверенного JWT `sub`. `DELETE/PUT /favorites/:type/:id` возвращают актуальный список.
- **Локализация**: добавлены ключи `auth.*` (recovery/update/rateLimit), `account.*` (avatarUrl/memberSince/loading/clear/errors), `favorites.*` (players/leagues) во все 5 словарей. Проверено: по 575 ключей в каждом, расхождений/пустых значений нет.

### Проверки

- `npm.cmd run typecheck` — успешно.
- `npm.cmd run typecheck --prefix backend` — успешно.
- Frontend production build во временный каталог (`%TEMP%\footly-frontend-auth-final`) — успешно; проектный `dist` не перезаписывался. Предупреждение Vite о размере чанка (~1.37 MB) осталось.
- Backend `tsc` emit во временный каталог (`%TEMP%\footly-backend-auth-final`) — успешно.
- Реальный Supabase/PostgreSQL не подключались; регистрация, RLS и синхронизация между устройствами вживую **не проверены**.

### Что нужно сделать вручную

1. Применить миграцию `backend/database/migrations/20261216_add_user_tables.sql` в тестовом/целевом Supabase (`cd backend; npm.cmd run db:apply -- database/migrations/20261216_add_user_tables.sql --yes`) после проверки на тестовой БД.
2. Задать env: frontend `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (Vercel); backend `SUPABASE_URL`, `SUPABASE_JWT_SECRET` (Render), `CORS_ORIGIN` с доменом фронта.
3. В Supabase Auth → URL Configuration прописать Site URL и Redirect URLs: `https://<domain>/login`, `https://<domain>/account/reset` (и localhost-аналоги для dev); проверить шаблоны писем подтверждения/сброса.
4. Проверить сценарии: регистрация → подтверждение email → вход → merge локального избранного → добавление/удаление/очистка → выход/повторный вход → второе устройство; RLS (доступ к чужому профилю/избранному запрещён).
5. При необходимости — загрузка аватара в Supabase Storage (сейчас поддерживается публичный URL).

## Этап 9 — точечный аудит Auth/PostgreSQL и исправления

### Исправлено

- **PATCH `/api/me` (частичное обновление)**: отсутствующее поле не меняется; `null` или пустая/пробельная строка очищают `username`/`avatarUrl` (в БД `NULL`); `updateProfile` собирает `SET` только по переданным полям (параметризованные значения, имена колонок захардкожены). Явные значения валидируются: `username` ≤ 60, `avatarUrl` — только корректный `https://` URL без credentials ≤ 2048, `language` — только `ru/en/es/pt/fr`, иначе 400. Тело, не являющееся JSON-объектом, — 400.
- **entity_id**: единая проверка `parseFavoriteId` (trim, непустой, ≤ 100 символов, без молчаливого обрезания) применяется в PUT/DELETE `/favorites/:type/:id`, merge и replace. Тип избранного также валидируется как строка из допустимого набора.
- **Конкурентность избранного**: все изменения (`addFavorite`, `removeFavorite`, `mergeFavorites`, `replaceFavorites`) выполняются в транзакции под транзакционной advisory-блокировкой `pg_advisory_xact_lock(7482001, hashtext(userId))` (пространство ключей 7482001, ключ — пользователь). Это сериализует операции одного пользователя даже между разными инстансами backend в PostgreSQL и не даёт merge/replace/add/remove перемешиваться и терять данные; блокировка снимается при COMMIT/ROLLBACK. Ответ со списком избранного читается внутри той же транзакции/блокировки. Семантика «last writer wins» для конкурирующих replace сохраняется. Важно: любые будущие write-пути в `user_favorites` должны брать ту же блокировку.
- **requireAuth**: `jwt.verify` с `algorithms: ["HS256"]` (проверка подписи, `exp`, `nbf`); дополнительно отклоняются токены без числового `exp`, с не-UUID `sub`, пустым токеном; `res.locals.userId` устанавливается только из проверенного `sub`. `user_id` из тела/query не принимается нигде в `/api/me`.
- **PostgreSQL/RLS**: зафиксировано в комментарии `backend/src/config/db.ts`: backend подключается напрямую через `DATABASE_URL` ролью из connection string; RLS не защищает эти запросы, если роль — владелец таблиц/BYPASSRLS (типично для Supabase `postgres`). Фактическая защита backend-запросов — `WHERE user_id = $1` из проверенного JWT во всех запросах `usersService`; RLS-политики из миграции защищают прямой доступ anon/authenticated (PostgREST). Проверка роли и RLS на реальном Supabase не выполнялась.

### Проверки

- Frontend `npm.cmd run typecheck` — успешно.
- Backend `npm.cmd run typecheck` — успешно.
- Статически проверено: SQL-параметризация, отсутствие user_id из клиента, JWT-верификация, advisory-lock транзакции, валидация полей.
- Требует реального Supabase/PostgreSQL: применение миграции, фактическая роль подключения (`rolsuper/rolbypassrls`), поведение RLS-политик, JWT-подпись реального проекта (HS256 secret vs новые signing keys), конкурентные сценарии на живой БД и интеграционные запросы `/api/me`.

## Этап 10 — заключительная точечная проверка Auth/PostgreSQL

### JWT

- `requireAuth` (`backend/src/middleware/auth.ts`) поддерживает **только HS256** и использует `SUPABASE_JWT_SECRET` (`backend/src/config/env.ts`). Проверка подписи, `exp`, `nbf`, наличие числового `exp`, UUID-формат `sub`, user id только из проверенного `sub`.
- Алгоритм подписи реального Supabase-проекта в репозитории не зафиксирован (env не читались). **Требуется ручная проверка в Supabase Dashboard → Project Settings → API (JWT Settings)**: если используется legacy JWT secret (HS256) — текущая реализация подходит; если включены асимметричные signing keys (RS256/ES256) — middleware вернёт 401 и потребуется проверка через JWKS.
- Комментарий в `backend/.env.example` и раздел в `backend/README.md` дополнены пояснением про HS256/legacy secret и JWKS. Секреты не выводились и не записывались.
- Frontend использует только `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY`; `service_role` на frontend отсутствует (упоминается только в backend CLI-скрипте загрузки логотипов).

### PostgreSQL

- Все операции избранного (`addFavorite`, `removeFavorite`, `mergeFavorites`, `replaceFavorites`) выполняются через `withTransaction` и один и тот же `PoolClient` для advisory-lock, изменения данных и чтения результата.
- `pg_advisory_xact_lock(7482001, hashtext(userId))` берётся до первого изменения данных во всех четырёх операциях (общая константа `FAVORITES_LOCK_NAMESPACE`, общий helper `lockUserFavorites`).
- Все запросы к `profiles` и `user_favorites` ограничены параметром `userId` из проверенного JWT; клиентский `user_id` не принимается.
- `withTransaction` исправлен: при ошибке `ROLLBACK` клиент освобождается с ошибкой (`client.release(releaseError)`), чтобы сломанное соединение не вернулось в пул; исходная ошибка сохраняется.

### Frontend

- `AccountPage` теперь отправляет `null` для пустых `username`/`avatarUrl` (явная очистка) и синхронизирует поля с ответом сервера; тип `updateProfile` в `src/api/me.ts` допускает `string | null`.
- `AuthContext`: методы `signUp/signIn/resetPassword/updatePassword` обёрнуты в `try/catch` с возвратом локализованной ошибки, `signOut` защищён от исключений. Маппинг ошибок Supabase и синхронизация избранного при входе/выходе проверены статически (union-merge при первом входе, refresh при фокусе, очистка при смене пользователя).

### Безопасный SQL для ручной проверки RLS (не выполнялся)

```sql
-- Только чтение системных каталогов; запускать в Supabase SQL Editor вручную.
SELECT current_user AS db_role,
       current_database() AS db_name,
       r.rolsuper,
       r.rolbypassrls,
       pg_get_userbyid(c.relowner) AS table_owner,
       c.relname AS table_name,
       c.relrowsecurity AS rls_enabled,
       c.relforcerowsecurity AS rls_forced
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_roles r ON r.rolname = current_user
WHERE n.nspname = 'public'
  AND c.relname IN ('profiles', 'user_favorites')
ORDER BY c.relname;

SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('profiles', 'user_favorites');
```

Если `rolsuper = true`, `rolbypassrls = true` или `table_owner = current_user`, RLS не защищает backend-запросы (ожидаемо для Supabase `postgres`); защита идёт из `WHERE user_id = $1`. RLS-политики защищают только доступы anon/authenticated через PostgREST.

### Проверки

- Frontend `npm.cmd run typecheck` — успешно.
- Backend `npm.cmd run typecheck` — успешно.
- Frontend production build во временный каталог `%TEMP%\footly-frontend-audit-final` — успешно; `dist` не тронут.
- Backend `tsc` emit во временный каталог `%TEMP%\footly-backend-audit-final` — успешно.
- Не выполнялись: SQL к production, миграции, реальные запросы к Supabase, проверка реального JWT/RLS.

## Этап 11 — проверка Supabase JWT через JWKS (ES256) + совместимость с HS256

### Зависимости

- Backend: `jsonwebtoken@9.0.3`, `@types/jsonwebtoken@9.0.10`, Node.js 26 (встроенные `crypto` и `fetch`), `tsx@4.19.2` для тестов. Новых зависимостей не добавлялось; `@supabase/supabase-js` на backend не используется (он только на frontend, `^2.120.1`).
- Подпись JWKS реализована на встроенных `node:crypto` (`createPublicKey` из JWK) + `jsonwebtoken.verify`.

### Реализовано

- **`backend/src/services/jwks.ts`**:
  - `buildSupabaseJwksUrl(SUPABASE_URL)` строит `https://PROJECT_REF.supabase.co/auth/v1/.well-known/jwks.json` из серверной конфигурации (требует `https`, кроме localhost; credentials запрещены). URL не захардкожен и не берётся из запроса/токена.
  - `JwksKeyResolver`: загрузка JWKS с таймаутом 5 с, кеш ключей по `kid` на 10 минут, coalescing одновременных запросов, cooldown 30 с между попытками (включая неудачные и запросы с неизвестным `kid`), ленивое обновление при неизвестном `kid` (ротация ключей), grace-использование ранее закешированного ключа при недоступности JWKS. Если ключа нет и JWKS недоступен — ошибка `JwksUnavailableError` → HTTP 503. Валидируются `kid`, `use=sig`, `key_ops` (verify), `alg`, `kty`/`crv` (EC P-256 для ES256, RSA для RS256).
- **`backend/src/services/accessToken.ts`** (вынесено без импорта конфигурации, чтобы тесты не читали `.env`):
  - Алгоритм из заголовка токена используется только для выбора верификатора и обязан входить в строгий allowlist `HS256/ES256/RS256`; `alg: none` и прочие отклоняются. В `jwt.verify` передаётся именно проверенный алгоритм.
  - ES256/RS256 проверяются публичным ключом из JWKS по `kid`; HS256 — только при заданном `SUPABASE_JWT_SECRET`.
  - Проверяются подпись, `exp` (обязателен числовой) и `nbf`, `sub` обязан быть UUID; возвращается только проверенный `sub`.
  - Статусы: невалидный/просроченный токен/неизвестный ключ — 401; JWKS недоступен и нет кеша — 503; ничего не настроено — 503.
- **`backend/src/middleware/auth.ts`**: `requireAuth` стал асинхронным (через `next(error)`), лениво создаёт резолвер JWKS из `config.supabase.url` и передаёт `SUPABASE_JWT_SECRET` для legacy HS256. `res.locals.userId` по-прежнему берётся только из проверенного `sub`. `service_role` не используется.
- **`backend/src/config/env.ts`**: комментарии к `SUPABASE_URL` (база для JWKS) и `SUPABASE_JWT_SECRET` (опциональный legacy HS256).
- **`backend/.env.example`**, **`backend/README.md`**: описаны JWKS/ES256, опциональный legacy HS256, кеширование/503 и запрет раскрытия секретов; значения секретов не добавлялись.
- **Тесты** (`backend/tests/auth.test.ts`, запуск `npm test` / `npm run test:auth` через `tsx --test`): 12 тестов на локально сгенерированных ключах P-256 и mock-JWKS (без сети и реального Supabase): валидный ES256 и кеширование JWKS, неверная подпись, истёкший токен, не-UUID `sub`, неизвестный `kid`, недоступность JWKS (503), grace-кеш при сбое обновления, legacy HS256 (валидный/неверный секрет/без секрета), HS256 при настроенном только JWKS, `alg: none`/мусорный токен, токен без `exp`, построение JWKS URL.

### Проверки

- Backend `npm.cmd run typecheck` — успешно.
- Backend `npm.cmd run test:auth` — 12/12 тестов прошли.
- Backend build (`tsc -p tsconfig.json`) во временный каталог `%TEMP%\footly-backend-jwks-build` — успешно; проектный `dist` не тронут.
- Frontend `npm.cmd run typecheck` — успешно (frontend не изменялся).

### Не проверено вживую (требует реального Supabase)

- Реальный ответ JWKS проекта (`https://PROJECT_REF.supabase.co/auth/v1/.well-known/jwks.json`) и формат ключей/`kid`.
- Реальный access token, выпущенный текущим ECC P-256 ключом Supabase, и токен, выпущенный previous HS256 ключом.
- Сетевая доступность JWKS из окружения backend (Render), таймауты и поведение при 503/недоступности.
- Ротация ключей на реальном проекте (появление нового `kid`) и проверка `SUPABASE_JWT_SECRET` в production.
- Роль PostgreSQL/RLS — по-прежнему требуется ручной SQL из этапа 10.

## Этап 12 — проверка реального публичного JWKS FOOTLY (ES256 P-256)

### Реально проверено

- Публичный JWKS проекта `https://tuyljmtlvqubtdwhgkaj.supabase.co/auth/v1/.well-known/jwks.json` доступен (HTTP 200), содержит 1 ключ: `kty=EC`, `alg=ES256`, `crv=P-256`, `use=sig`, `key_ops=["verify"]`, `kid=eac4445f-261d-462d-b128-cb983a4c9f69`.
- `JwksKeyResolver` реально загрузил этот JWKS и принял ключ через `createPublicKey`; экспорт ключа подтвердил `asymmetricKeyType=ec`, `kty=EC`, `crv=P-256`, наличие `x`/`y`. Секреты и пользовательские токены не использовались.
- Публичный ключ реально участвует в проверке подписи: токен, подписанный другим (локально сгенерированным) P-256 ключом с тем же `kid`, отклонён с 401.
- Добавлен интеграционный тест `backend/tests/auth-jwks.integration.test.ts` (`npm run test:jwks:live`): грузит публичный JWKS (URL можно переопределить `SUPABASE_JWKS_TEST_URL`), проверяет формат ключа и отклонение поддельной подписи; при недоступности сети тест пропускается (skip), без секретов и реальных токенов.
- Добавлены локальные тесты: точный формат ключа Supabase; ES256 middleware на Express без `SUPABASE_JWT_SECRET` (200 и `userId` из `sub`); HTTP 401 для отсутствующего/невалидного токена; HTTP 503 при сетевой ошибке JWKS; таймаут запроса JWKS и повторный запрос в cooldown-окне также дают 503.
- Исправлено различение 401/503 в cooldown-окне: если последняя загрузка JWKS не удалась и ключа в кеше нет — `JwksUnavailableError` → 503; если загрузка успешна, но `kid` отсутствует — 401.
- `requireAuth` вынесен в фабрику `createRequireAuth` (без конфигурации) для тестируемости; `backend/src/middleware/auth.ts` остался тонкой обвязкой с `SUPABASE_URL` и опциональным `SUPABASE_JWT_SECRET`.
- Конфигурация Render проверена статически: `render.yaml` в репозитории нет, переменные задаются вручную; backend требует `SUPABASE_URL` (база для JWKS) и опционально `SUPABASE_JWT_SECRET` только для legacy HS256; `DATABASE_URL`, `CORS_ORIGIN` — как раньше. Документация обновлена в `backend/README.md` и `backend/.env.example`.

### Локально (не на реальном Supabase)

- Выпуск реального access token текущим ECC-ключом Supabase и его приём middleware не проверялись (реальные пользовательские токены не запрашивались).
- Реальный legacy HS256 токен не проверялся; совместимость проверена только локально сгенерированными токенами и тестовым секретом.
- Проверка из Render-окружения (доступность JWKS, DNS/egress) не выполнялась; проверка шла из локального окружения.
- Ротация ключей на реальном проекте и роль PostgreSQL/RLS не проверялись.

### Проверки

- Backend `npm.cmd run typecheck` — успешно.
- `npm.cmd run test:auth` — 16/16 тестов прошли (локальные ключи/mock-JWKS/Express HTTP-статусы).
- `npm.cmd run test:jwks:live` — 1/1 тест прошёл (реальный публичный JWKS проекта).
- `.env`, настройки Supabase, production, миграции и данные не изменялись; `dist` не пересобирался; commit/push не выполнялись.

## Этап 13 — аудит миграции `20261216_add_user_tables.sql`

### Проверено

- Миграция создаёт `profiles` и `user_favorites` только в схеме `public` (после аудита все имена таблиц/индексов/политик явно квалифицированы `public.`, а проверка существования политик фильтрует `schemaname = 'public'` — ранее всё зависело от `search_path` сессии применения).
- `profiles.user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE`; `user_favorites.user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE`; PK `(user_id, entity_type, entity_id)`; CHECK `entity_type IN ('team','player','league','match')`; `language DEFAULT 'en'`, `updated_at NOT NULL DEFAULT now()`, `created_at NOT NULL DEFAULT now()`.
- Индексы: `idx_profiles_username`, `idx_user_favorites_user_id`, `idx_user_favorites_type_id`; PK `user_favorites` уже покрывает префикс `user_id` (отдельный индекс `user_id` избыточен, но безопасен).
- RLS включён на обеих таблицах; политики `FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)` создаются идемпотентно через `DO`-блок с проверкой по схеме, таблице и имени политики. `FORCE ROW LEVEL SECURITY` не включён — владелец таблиц (`postgres`) и роли с `BYPASSRLS` RLS обходят; backend защищает запросы через `WHERE user_id = $1`.
- Повторный запуск безопасен: `CREATE TABLE/INDEX IF NOT EXISTS`, идемпотентные `ALTER TABLE ... ENABLE RLS` и проверки политик; деструктивных операций нет. `IF NOT EXISTS` не исправляет уже существующую таблицу с отличающейся структурой — перед применением проверить, что таблиц ещё нет или они соответствуют схеме.
- Миграция не трогает существующие футбольные таблицы и данные (`leagues`, `teams`, `matches` и др.), только создаёт две новые таблицы в `public` и объекты для них.
- Сверка с `usersService.ts`/`routes/me.ts`: колонки, PK для `ON CONFLICT (user_id, entity_type, entity_id)`, допустимые `entity_type`, nullable-поля профиля и `updated_at` соответствуют запросам. Ограничения длины (`username` ≤ 60, `avatarUrl` ≤ 2048, `entity_id` ≤ 100, `language` allowlist, лимит 500 избранных) реализованы в API; в БД дополнительных CHECK на длину/language нет (не блокер, т.к. запись идёт через backend).
- Миграция не применялась; проверки только статический аудит файла.
