import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react'
import mark from './media/footly-mark.svg?inline'
export { mark }
export const printing = createContext(false)
export const ease = [0.16, 0.85, 0.25, 1] as const
const assets = import.meta.glob<string>('./media/*.{png,webp,jpg}', { eager: true, import: 'default' })
export const crest = (id: number) => assets['./media/' + id + '.png']
export const shot = (name: string) => assets['./media/' + name + '.jpg'] ?? assets['./media/' + name + '.webp']
export const fmt = (n: number, d = 0) => n.toLocaleString('ru-RU', { maximumFractionDigits: d })
export function Count({ value, d = 0 }: { value: number; d?: number }) {
  const quiet = useContext(printing),
    reduce = useReducedMotion()
  const ref = useRef(0)
  const [num, set] = useState(0)
  useEffect(() => {
    if (quiet || reduce) return
    const a = animate(ref.current, value, {
      duration: 0.56,
      ease,
      onUpdate: (v) => {
        ref.current = v
        set(v)
      },
    })
    return () => a.stop()
  }, [value, quiet, reduce])
  return <>{fmt(quiet || reduce ? value : num, d)}</>
}
export function Rise({
  children,
  delay = 0,
  cls = '',
}: {
  children: ReactNode
  delay?: number
  cls?: string
}) {
  const paper = useContext(printing),
    reduce = useReducedMotion()
  return (
    <motion.div
      className={cls}
      initial={paper || reduce ? false : { y: 22, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.52, ease, delay }}
    >
      {children}
    </motion.div>
  )
}
export function Header({ label, title }: { label: string; title: string }) {
  return (
    <header>
      <div className="bar">
        <span className="eyebrow">{label}</span>
        <div className="brand">
          <img src={mark} alt="" />
          FOOTLY
        </div>
      </div>
      <h2>{title}</h2>
    </header>
  )
}
export const screens = [
  ['start', 'Главная страница', 'Навигация по разделам'],
  ['fixtures', 'Матчи', 'Найти встречу по дате и лиге, проверить её статус.'],
  ['clubs', 'Команды', 'Найти клуб по городу и открыть его состав.'],
  ['directory', 'Игроки', 'Выбрать позицию и сравнить показатели за сезон.'],
  ['leagues', 'Лиги', 'Открыть турнир и посмотреть расписание.'],
  ['fulltable', 'Турнирные таблицы', 'Сравнить позиции клубов и набранные очки.'],
  ['fullanalytics', 'Аналитика', 'Проследить, как меняется результативность по турам.'],
  ['saved', 'Избранное', 'Сохранённые команды и матчи'],
  ['search', 'Общий поиск', 'Быстрые ссылки'],
  ['query', 'Результаты поиска', 'Поиск по части названия'],
  ['matchFilter', 'Фильтры матчей', 'Дата, лига и статус'],
  ['teamFilter', 'Фильтры команд', 'Город и лига'],
  ['playerFilter', 'Фильтры игроков', 'Позиция и лига'],
  ['before0', 'Матчи без фильтров', 'Исходный список'],
  ['before1', 'Команды без фильтров', 'Исходный список'],
  ['before2', 'Игроки без фильтров', 'Исходный список'],
]
export const titles = [
  'FOOTLY',
  'Проблема',
  'Главная страница',
  'Поиск турнира',
  'Поиск и фильтры',
  'Анализ статистики',
  'Избранное',
  'Бизнес-модель',
  'Финансовая модель',
  'Технологии',
  'Итоги проекта',
]
export const notes = [
  [
    'Я разработал FOOTLY для тех, кто следит за футболом. Покажу, как найти турнир, сравнить команды и сохранить интересующий клуб.',
    'Описание проекта FOOTLY и src/App.tsx',
  ],
  [
    'Представим, что нужно узнать, когда играет команда и какое место она занимает. При работе с разными сайтами один и тот же турнир приходится искать несколько раз.',
    'Задача проекта из описания автора',
  ],
  [
    'Отправной точкой может стать лига, команда или игрок. В каждом разделе есть свои фильтры. Общий поиск доступен в шапке сайта.',
    'src/components/layout/Sidebar.tsx и SearchPalette.tsx',
  ],
  [
    'С главной страницы можно перейти к нужному разделу. Если известно хотя бы часть названия турнира, общий поиск предложит подходящие варианты и откроет страницу выбранного турнира.',
    'src/pages/HomePage.tsx, LeaguesPage.tsx и src/components/layout/SearchPalette.tsx',
  ],
  [
    'На этом слайде можно сравнить списки до и после применения фильтров. В разделах матчей, команд и игроков набор параметров отличается, но принцип одинаков: условия сокращают список до релевантных результатов.',
    'src/pages/MatchesPage.tsx, TeamsPage.tsx и PlayersPage.tsx',
  ],
  [
    'На странице турнира доступна таблица команд. Раздел аналитики объединяет показатели и показывает графики, когда для них есть данные.',
    'src/pages/LeagueDetailPage.tsx, AnalyticsPage.tsx и src/data/analytics.ts',
  ],
  [
    'Раздел избранного собирает отмеченные клубы и матчи. На снимке показано пустое состояние до входа в аккаунт.',
    'src/context/FavoritesContext.tsx и src/pages/FavoritesPage.tsx',
  ],
  [
    'Сейчас основные разделы доступны без оплаты. Планируемая цена PRO составляет 500 рублей в месяц. Спрос на платные функции ещё предстоит проверить.',
    'Условия подписки из задания автора',
  ],
  [
    'При 200 подписчиках выручка составит 100 тысяч рублей в месяц. Вычитаю 50 тысяч расходов и делю 300 тысяч вложений на остаток. Получается 6 месяцев. Меняя параметры, можно показать, при каких условиях вложения не окупаются.',
    'Сценарии условные. Порог равен расходам, делённым на тариф, с округлением вверх. Годовая выручка равна месячной, умноженной на 12.',
  ],
  [
    'При выборе раздела интерфейс запрашивает данные у сервера и отображает полученный список. Подробную схему можно открыть в меню презентации.',
    'Архитектура из описания проекта, src/api/football.ts и backend/src/providers',
  ],
  [
    'На примере одной лиги я показал, как в FOOTLY отыскать турнир, прочитать таблицу и сохранить клуб, чтобы не повторять поиск.',
    'Экраны локальной сборки FOOTLY',
  ],
]
