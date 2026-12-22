import { useContext, useState } from 'react'
import { ArrowUpRight, CalendarRange, ChartNoAxesColumn, Users, Star, Search } from 'lucide-react'
import { Rise, mark, printing, shot, screens, crest } from './common'
type Viewer = { open: (id: number) => void }
function Photo({ n, open, cls = '' }: { n: number; cls?: string } & Viewer) {
  return (
    <button className={'photo ' + cls} title={screens[n][1]} onClick={() => open(n)}>
      <img alt={screens[n][1]} src={shot(screens[n][0])} />
    </button>
  )
}
export function Footer({ index }: { index: number }) {
  return (
    <>
      {index > 0 && (
        <div className="sig">
          <img src={mark} alt="" />
          FOOTLY
        </div>
      )}
      <footer>
        <span>{String(index + 1).padStart(2, '0')}</span>
        <i />
        11
      </footer>
    </>
  )
}
function Label({ t }: { t: string }) {
  return <div className="topic">{t}</div>
}
function Wake({ front = false }: { front?: boolean }) {
  return (
    <svg
      className={'wake ' + (front ? 'front' : '')}
      viewBox="0 0 1600 900"
      fill="none"
      aria-hidden="true"
    >
      {Array.from({ length: front ? 9 : 54 }, (_, i) => (
        <path
          key={i}
          d={
            front
              ? 'M 430 1010 C 940 ' +
                (605 + i * 14) +
                ' 1180 ' +
                (996 + i * 6) +
                ' 1730 ' +
                (331 + i * 12)
              : 'M -260 ' +
                (840 + 3 * i) +
                ' C 685 ' +
                (900 - 6 * i) +
                ' 970 ' +
                (650 + 8 * i) +
                ' 1660 ' +
                (-265 + i * 11)
          }
          stroke={i % 8 === 0 ? '#99ffbd' : '#3be689'}
          strokeOpacity={front ? 0.7 - i * 0.06 : 0.09 + (0.38 * i) / 54}
          strokeWidth={front ? (i === 0 ? 2.8 : 1) : 1.1}
        />
      ))}
    </svg>
  )
}
export function Cover() {
  return (
    <>
      <Wake />
      <div className="orb">
        <img src={shot('hero')} alt="" />
      </div>
      <Wake front />
      <div className="introTop">
        <img src={mark} alt="" />
        Защита IT-проекта
      </div>
      <div className="covercopy">
        <Rise>
          <h1>
            FOOTLY<span>.</span>
          </h1>
        </Rise>
        <Rise delay={0.1}>
          <p>
            Платформа для анализа
            <br />
            футбольной статистики
          </p>
        </Rise>
      </div>
    </>
  )
}
export function Problem() {
  return (
    <>
      <Label t="Проблема" />
      <Rise>
        <h2>
          Данные о клубе
          <br />
          <em>на разных сайтах</em>
        </h2>
      </Rise>
      <div className="problemcopy">
        <p>
          Болельщик ищет расписание на одном сайте, турнирную таблицу на другом, а статистику
          игроков на третьем.
        </p>
        <p>Каждый раз приходится заново искать клуб и проверять, за какой сезон указаны данные.</p>
      </div>
      <div className="converge">
        <svg width="745" height="565" fill="none" viewBox="0 0 745 565">
          {[94, 282, 470].map((y, i) => (
            <g key={y}>
              <path
                stroke="#166240"
                strokeOpacity=".31"
                strokeWidth="2"
                d={'M340 ' + y + ' C 495 ' + y + ' 420 282 614 282'}
              />
              <path
                className="signal"
                pathLength="100"
                stroke="#11935a"
                strokeLinecap="round"
                strokeWidth="5"
                strokeDasharray="9 91"
                strokeDashoffset={i * 19}
                d={'M340 ' + y + ' C 495 ' + y + ' 420 282 614 282'}
              />
            </g>
          ))}
          <circle cx="613" cy="282" r="118" stroke="#238953" strokeOpacity=".26" />
          <circle cx="613" cy="282" r="99" stroke="#238953" strokeOpacity=".5" />
        </svg>
        {(
          [
            ['Расписание', CalendarRange],
            ['Таблица лиги', ChartNoAxesColumn],
            ['Игроки', Users],
          ] as const
        ).map(([v, I], i) => (
          <div className="origin" key={v} style={{ top: [54, 242, 430][i] }}>
            <I strokeWidth={1.7} />
            {v}
          </div>
        ))}
        <img src={mark} alt="FOOTLY" />
      </div>
      <div className="resolve">
        <strong>FOOTLY</strong> объединяет расписание, таблицы и статистику в одном интерфейсе.
      </div>
    </>
  )
}
export function Solution({ open }: Viewer) {
  return (
    <>
      <Label t="Главная страница" />
      <div className="leftIntro">
        <Rise>
          <h2>
            С чего
            <br />
            начать<span>?</span>
          </h2>
        </Rise>
        <Rise delay={0.12}>
          <p>На главной странице можно сразу открыть текущие матчи или перейти к аналитике.</p>
          <p>
            Через меню можно открыть нужный раздел, а{' '}
            <button className="jump" onClick={() => open(8)}>
              поиск
            </button>{' '}
            помогает быстро перейти к турниру.
          </p>
        </Rise>
      </div>
      <div className="homeDevice">
        <Photo n={0} open={open} />
      </div>
      <div className="mouse">
        <svg width="55" height="65" viewBox="0 0 55 65">
          <path fill="#48f595" stroke="#081e12" strokeWidth="3" d="M5 5L49 35L30 38L20 57Z" />
        </svg>
      </div>
    </>
  )
}
export function Product({ open }: Viewer) {
  return (
    <>
      <Label t="Поиск турнира" />
      <Rise>
        <h2>
          От поиска лиги до <em>таблицы</em>
        </h2>
      </Rise>
      <div className="directory">
        <Photo n={5} open={open} />
        <p>
          <b>Таблица турнира</b> показывает положение команд, результаты и набранные очки.
        </p>
      </div>
      <div className="queryText">
        <p>
          Поиск предлагает турниры по части названия. Выбранный результат открывает страницу с
          таблицей и матчами.
        </p>
      </div>
      <Rise delay={0.14} cls="searchFloat">
        <Photo n={9} open={open} />
      </Rise>
      <div className="tags screenOnly">
        {[1, 2, 3, 4, 5, 6, 7].map((n) => (
          <button key={n} onClick={() => open(n)}>
            {screens[n][1]}
            <ArrowUpRight size={17} />
          </button>
        ))}
      </div>
      <div className="shortcut">
        <Search size={22} />
        Быстрый поиск <kbd>Ctrl</kbd> + <kbd>K</kbd>
      </div>
    </>
  )
}
export function Filters({ open }: Viewer) {
  const paper = useContext(printing)
  const [active, set] = useState(true)
  return (
    <>
      <Label t="Фильтры" />
      <h2>
        Поиск <em>по фильтрам</em>
      </h2>
      {!paper && (
        <div className="switch">
          {['Без фильтров', 'С фильтрами'].map((s, i) => (
            <button key={s} onClick={() => set(!!i)} aria-pressed={active === !!i}>
              {s}
            </button>
          ))}
        </div>
      )}
      <div className="filterlist">
        {[
          [
            'Матчи',
            'Дата, турнир и статус помогают показать только подходящие матчи.',
            'В календаре видны игры разных лиг за выбранный день.',
          ],
          [
            'Команды',
            'Поиск по названию или городу и фильтр турнира сокращают список команд.',
            'В каталоге видны команды из разных городов и лиг.',
          ],
          [
            'Игроки',
            'Позиция и турнир помогают сравнить игроков по сезонным показателям.',
            'В общем списке встречаются игроки всех позиций.',
          ],
        ].map(([t, d, b], i) => (
          <Rise key={t} delay={i * 0.07} cls="fl">
            <h3>{t}</h3>
            <p>{active ? d : b}</p>
            <Photo n={(active ? 10 : 13) + i} open={open} key={String(active)} />
          </Rise>
        ))}
      </div>
    </>
  )
}
export function Insights({ open }: Viewer) {
  return (
    <>
      <Label t="Статистика" />
      <div className="analyticsIntro">
        <h2>
          Аналитика
          <br />
          <em>матчей</em>
        </h2>
        <p>
          Раздел собирает показатели матчей и команд. Когда данные доступны, графики показывают
          изменения по ходу сезона.
        </p>
      </div>
      <Rise cls="dataShot">
        <Photo n={6} open={open} />
      </Rise>
      <div className="legend">
        <span>Забитые голы</span>
        <span>Ожидаемые голы (xG)</span>
      </div>
      <div className="explain">
        Сравнение голов и xG помогает оценить результативность относительно качества моментов.
      </div>
      <small className="dataNote">
        Доступность графиков зависит от данных по выбранному турниру и периоду.
      </small>
    </>
  )
}
export function Saved({ open }: Viewer) {
  return (
    <>
      <Label t="Избранное" />
      <div className="crests">
        {[57, 86, 524].map((n, i) => (
          <div key={n} style={{ transform: 'rotate(' + [-15, 7, 17][i] + 'deg)' }}>
            <img src={crest(n)} alt="" />
          </div>
        ))}
      </div>
      <div className="saveText">
        <h2>
          Свои клубы
          <br />
          <em>под рукой</em>
        </h2>
        <p>Интересующие клубы и матчи можно собрать в одном разделе и быстро вернуться к ним.</p>
        <p>После входа в аккаунт здесь появятся сохранённые элементы.</p>
      </div>
      <Rise cls="favScreen">
        <Photo n={7} open={open} />
      </Rise>
      <Star className="favStar" strokeWidth={1.3} size={110} />
    </>
  )
}
export function Plans() {
  return (
    <>
      <Label t="Бизнес-модель" />
      <div className="pricing">
        {[
          [
            'FOOTLY',
            'Доступно сейчас',
            '0',
            'Расписание и результаты матчей',
            'Профили команд и игроков',
            'Турнирные таблицы и базовая статистика',
            'Избранные клубы и матчи',
          ],
          [
            'FOOTLY PRO',
            'Предлагаемая подписка',
            '500',
            'Расширенная статистика команд и игроков',
            'Подробный анализ матчей',
            'Дополнительные инструменты сравнения',
            'Прогнозы с объяснением факторов',
            'Аналитические материалы для подписчиков',
          ],
        ].map(([t, u, n, ...texts], i) => (
          <Rise cls="offer" key={t} delay={i * 0.1}>
            <h2>{t}</h2>
            <p>{u}</p>
            <div className="cost">
              <strong>{n} ₽</strong>в месяц
            </div>
            {texts.map((s) => (
              <div key={s} className="line">
                <i />
                {s}
              </div>
            ))}
          </Rise>
        ))}
      </div>
    </>
  )
}
export function Tech() {
  return (
    <>
      <Label t="Технологии" />
      <h2>
        Как на сайте появляется <em>расписание</em>
      </h2>
      <div className="pipeline">
        <svg viewBox="0 0 1440 240" fill="none">
          <path d="M160 120H1280" stroke="#91ffb8" strokeOpacity=".3" strokeWidth="2" />
          <path
            className="signal"
            pathLength="100"
            d="M160 120H1280"
            stroke="#49ec94"
            strokeWidth="5"
            strokeDasharray="4 46"
          />
          {[200, 720, 1240].map((x) => (
            <circle
              key={x}
              cx={x}
              cy={120}
              r="96"
              stroke="#56de91"
              strokeOpacity=".28"
              strokeDasharray="3 7"
            />
          ))}
        </svg>
        {[
          [
            '01',
            'Выбор раздела',
            'Пользователь открывает Matches. Сайт запрашивает расписание у сервера.',
            'React и TypeScript',
            'Vercel',
          ],
          [
            '02',
            'Запрос данных',
            'Сервер получает из базы сведения о матчах и передаёт их сайту.',
            'Node.js и Express',
            'PostgreSQL в Supabase',
          ],
          [
            '03',
            'Календарь',
            'Пользователь выбирает дату и лигу, чтобы увидеть нужные встречи.',
            'Tailwind CSS и Motion',
            'Интерфейс',
          ],
        ].map(([n, t, d, a, b], i) => (
          <Rise key={n} delay={i * 0.12}>
            <div className="stepnum">{n}</div>
            <h3>{t}</h3>
            <p>{d}</p>
            <b>{a}</b>
            <small>{b}</small>
          </Rise>
        ))}
      </div>
    </>
  )
}
export function End({ open }: Viewer) {
  return (
    <>
      <div className="endtitle">
        <h2>
          FOOTLY<span>.</span>
        </h2>
      </div>
      <div className="endball">
        <img src={shot('hero')} alt="" />
      </div>
      <div className="exitText">
        <Rise>
          <p>
            От поиска турнира
            <br />
            до анализа статистики
            <br />
            на одном сайте.
          </p>
        </Rise>
        <button className="screenOnly replay" onClick={() => open(0)}>
          Открыть галерею сайта <ArrowUpRight size={24} />
        </button>
      </div>
    </>
  )
}
