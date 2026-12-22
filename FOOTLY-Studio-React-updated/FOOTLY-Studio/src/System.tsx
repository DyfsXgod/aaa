import { useContext } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Cloud, Database, Monitor, RadioTower, Server, CodeXml, ArrowRight } from 'lucide-react'
import { Header, printing, Rise, ease } from './common'
const parts = [
  [
    800,
    235,
    RadioTower,
    'Внешние источники',
    'API-Football и Pitch API',
    'В проекте есть модули для получения и преобразования данных внешних поставщиков.',
  ],
  [
    1260,
    322,
    Server,
    'Backend API',
    'Node.js и Express',
    'Сервер обрабатывает запросы и возвращает данные о лигах, клубах, матчах и таблицах.',
  ],
  [
    1260,
    578,
    Database,
    'PostgreSQL',
    'База данных в Supabase',
    'Здесь хранятся сведения о турнирах, составах команд и матчах.',
  ],
  [
    340,
    578,
    Cloud,
    'Supabase Storage',
    'Изображения клубов',
    'Клиент загружает эмблемы из хранилища. Если файл недоступен, он обращается к резервному источнику.',
  ],
  [
    340,
    322,
    Monitor,
    'Frontend',
    'React и TypeScript',
    'В браузере болельщик выбирает матч и видит его счёт, события и статистику обеих команд.',
  ],
] as const
type Selection = { selected: number; onPick: (id: number) => void }
export function Architecture({ selected: active, onPick: pick }: Selection) {
  const paper = useContext(printing),
    reduce = useReducedMotion()
  return (
    <>
      <Header label="Архитектура системы" title="Компоненты FOOTLY" />
      <svg className="lines" width="1600" height="900" fill="none" aria-hidden="true">
        <circle
          cx="800"
          cy="450"
          r="141"
          stroke="#52eba3"
          strokeOpacity=".33"
          strokeWidth="8"
          strokeDasharray="1 9"
        />
        {parts.map(([x, y], i) => (
          <motion.path
            key={i}
            d={
              x === 800
                ? 'M800 450V235'
                : 'M800 450C' +
                  (x < 800 ? 610 : 990) +
                  ' 450 ' +
                  (x < 800 ? 693 : 907) +
                  ' ' +
                  y +
                  ' ' +
                  x +
                  ' ' +
                  y
            }
            stroke={i === active ? '#51efa3' : '#337b61'}
            strokeWidth={i === active ? 4 : 2.5}
            initial={paper || reduce ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.48, delay: i * 0.11, ease }}
          />
        ))}
      </svg>
      <div className="hub">FOOTLY</div>
      {parts.map(([x, y, Icon, t, s], i) => (
        <motion.button
          key={i}
          className="node"
          aria-pressed={i === active}
          onClick={() => pick(i)}
          style={{ left: x - 220, top: y - 60 }}
          initial={paper || reduce ? false : { opacity: 0, scale: 0.92 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.34, delay: 0.25 + i * 0.11, ease }}
        >
          <Icon size={41} />
          <span>
            <b>{t}</b>
            {s}
          </span>
        </motion.button>
      ))}
      <div className="detail">
        <b>{parts[active][3]}</b>
        <span key={active}>{parts[active][5]}</span>
      </div>
    </>
  )
}
const stack = [
  [
    'Интерфейс',
    'Vercel',
    [
      ['React', 'Компоненты страниц'],
      ['Vite', 'Сборка приложения'],
      ['Tailwind CSS', 'Стили и сетка'],
      ['Motion', 'Анимации и переходы'],
    ],
  ],
  [
    'Сервер',
    'Render',
    [
      ['Node.js', 'Выполнение кода на сервере'],
      ['Express', 'Маршруты и обработка HTTP-запросов'],
      ['TypeScript', 'Типы данных на сервере и клиенте'],
    ],
  ],
  [
    'Данные',
    'Supabase',
    [
      ['PostgreSQL', 'Хранение футбольных данных'],
      ['Supabase', 'Размещение базы данных'],
      ['Storage', 'Файлы с эмблемами клубов'],
    ],
  ],
] as const
export function Stack() {
  const icons = [Monitor, CodeXml, Database]
  return (
    <>
      <Header label="Технологический стек" title="Как сайт получает список матчей" />
      <div className="stack">
        {stack.map(([t, h, rows], i) => {
          const Icon = icons[i]
          return (
            <Rise key={t} delay={i * 0.1} cls="layer">
              <div className="layerTitle">
                <Icon size={36} />
                <h3>{t}</h3>
              </div>
              <div className="host">{h}</div>
              {rows.map(([tech, role]) => (
                <div key={tech} className="technology">
                  <b>{tech}</b>
                  <p>{role}</p>
                </div>
              ))}
            </Rise>
          )
        })}
      </div>
      <div className="flow">
        <span>
          Запрос <b>GET /api/matches</b>
        </span>
        <ArrowRight />
        <span>
          Сервер читает <b>matches</b>
        </span>
        <ArrowRight />
        <span>
          Клиент получает <b>JSON</b>
        </span>
      </div>
    </>
  )
}
