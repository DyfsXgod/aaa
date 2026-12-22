import { useContext, useState } from 'react'
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  ReferenceLine,
  CartesianGrid,
  LabelList,
} from 'recharts'
import { RotateCcw } from 'lucide-react'
import { printing, fmt, Header, Count, Rise } from './common'
import { calculate, scenarios, type Model } from './model'
import { initial } from './model'
const controls = [
  ['people', 'Платные подписчики', 1000, 1000000, 'чел.'],
  ['price', 'Подписка в месяц', 2000, 100000, '₽'],
  ['cost', 'Инфраструктура и сервисы в месяц', 200000, 100000000, '₽'],
  ['initial', 'Вложения в разработку', 1500000, 999999999, '₽'],
] as const
const money = (n: number) => fmt(n) + ' ₽'
const compact = (n: number) =>
  Math.abs(n) >= 1e9
    ? fmt(n / 1e9, 2) + ' млрд'
    : Math.abs(n) >= 1e6
      ? fmt(n / 1e6, 2) + ' млн'
      : Math.abs(n) >= 1e3
        ? fmt(n / 1000, 2) + ' тыс.'
        : fmt(n)
function Input({
  control,
  value,
  update,
}: {
  control: (typeof controls)[number]
  value: number
  update: (n: number) => void
}) {
  const [key, title, base, max, unit] = control
  const paper = useContext(printing)
  const [draft, setDraft] = useState<string | null>(null)
  const range = Math.min(max, Math.max(base, Math.ceil(value / base) * base))
  return (
    <div className="control">
      <label htmlFor={(paper ? 'print-' : '') + key}>{title}</label>
      <div>
        <input
          id={(paper ? 'print-' : '') + key}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={draft ?? fmt(value)}
          onFocus={(e) => e.target.select()}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
          }}
          onChange={(e) => {
            const s = e.target.value.replace(/\s/g, '')
            if (!/^\d*$/.test(s)) return
            const n = Math.min(max, Number(s))
            setDraft(s ? String(n) : '')
            update(n)
          }}
        />
        <span>{unit}</span>
      </div>
      <input
        aria-label={title + ' — шкала'}
        type="range"
        min="0"
        max={range}
        step={key === 'people' ? 1 : key === 'price' ? 5 : key === 'cost' ? 500 : 1000}
        value={value}
        style={{
          background: 'linear-gradient(to right,#3ddc84 ' + (value / range) * 100 + '%,#303b44 0%)',
        }}
        onChange={(e) => update(+e.target.value)}
      />
    </div>
  )
}
export function Finance({ m, set }: { m: Model; set: (m: Model) => void }) {
  const paper = useContext(printing)
  const { revenue, annual, profit, threshold, payback } = calculate(m)
  const rows = scenarios.map((s) => ({ ...s, ...calculate({ ...m, ...s }) }))
  const data = [
    { label: 'Выручка', n: revenue },
    { label: 'Расходы', n: m.cost },
    { label: 'Прибыль', n: profit },
  ]
  const months =
    payback === null
      ? 'Не окупается'
      : (payback > 0 && payback < 0.01 ? '< 0,01' : fmt(payback, 2)) + ' мес.'
  return (
    <>
      <Header label="Финансовая модель" title="Окупаемость FOOTLY PRO" />
      <div className="assume">
        Базовая цена составляет 500 ₽ в месяц. Остальные показатели условны. В расчёте число
        подписчиков за год не меняется.
      </div>
      <div className="finance">
        {paper ? (
          <div className="printCalc">
            {[
              ['Платные подписчики', fmt(m.people) + ' чел.'],
              ['Подписка в месяц', money(m.price)],
              ['Расходы в месяц', money(m.cost)],
              ['Вложения в разработку', money(m.initial)],
              ['Выручка за месяц', money(revenue)],
              ['Выручка за год', money(annual)],
              ['Прибыль за месяц', money(profit)],
              [
                'Порог безубыточности',
                threshold === null ? 'Недостижим' : fmt(threshold) + ' чел.',
              ],
              ['Окупаемость', months],
            ].map(([label, v]) => (
              <div key={label}>
                <span>{label}</span>
                <b>{v}</b>
              </div>
            ))}
          </div>
        ) : (
          <Rise cls="sliders panel">
            <div className="caption">
              Параметры
              <button
                title="Сбросить параметры"
                className="screenOnly"
                onClick={() => set(initial)}
              >
                <RotateCcw size={23} /> Сбросить
              </button>
            </div>
            {controls.map((c) => (
              <Input
                key={c[0]}
                control={c}
                value={m[c[0]]}
                update={(v) => set({ ...m, [c[0]]: v })}
              />
            ))}
          </Rise>
        )}
        <div className="results">
          <div className="metrics">
            {[revenue, annual, profit].map((n, i) => (
              <Rise delay={i * 0.07} key={i} cls="metric">
                <label>{['Выручка в месяц', 'Выручка за год', 'Прибыль в месяц'][i]}</label>
                <strong
                  style={{
                    color: i === 2 ? (n < 0 ? '#d4dfdc' : 'var(--green)') : '',
                    fontSize: money(n).length > 14 ? 24 : money(n).length > 11 ? 28 : 34,
                  }}
                >
                  <Count value={n} /> ₽
                </strong>
              </Rise>
            ))}
          </div>
          <div className="balance">
            <div
              className="chart"
              aria-label="Сравнение месячной выручки, расходов и прибыли в рублях"
            >
              <BarChart
                width={paper ? 695 : 546}
                height={paper ? 306 : 208}
                data={data}
                margin={{ top: 35, bottom: 3, left: 1, right: 1 }}
                accessibilityLayer={false}
              >
                <CartesianGrid vertical={false} stroke="#ffffff13" />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: '#bcc9d0', fontSize: paper ? 21 : 18 }}
                  height={31}
                  tickMargin={8}
                />
                <YAxis
                  hide
                  domain={[(v: number) => Math.min(v * 1.35, 0), (v: number) => Math.max(1, v)]}
                />
                <ReferenceLine y={0} stroke="#92a49e" />
                <Bar
                  dataKey="n"
                  barSize={paper ? 130 : 92}
                  radius={[5, 5, 0, 0]}
                  isAnimationActive={
                    !paper && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
                  }
                  animationDuration={510}
                >
                  {data.map(({ n }, i) => (
                    <Cell key={i} fill={['#47ee95', '#71978a', n < 0 ? '#b8c5c2' : '#ccf5dc'][i]} />
                  ))}
                  <LabelList
                    dataKey="n"
                    content={(props) => {
                      const n = Number(props.value)
                      return (
                        <text
                          textAnchor="middle"
                          x={Number(props.x) + Number(props.width) / 2}
                          y={Math.min(Number(props.y), Number(props.y) + Number(props.height)) - 10}
                          fontSize={paper ? 23 : 18}
                          fontWeight={550}
                          fill="#f3f8fa"
                        >
                          {compact(n)} ₽
                        </text>
                      )
                    }}
                  />
                </Bar>
              </BarChart>
            </div>
            <div className="returns">
              <div>
                Порог безубыточности
                <b>{threshold === null ? 'Недостижим' : fmt(threshold) + ' чел.'}</b>
              </div>
              <div>
                Срок окупаемости<b style={{ color: profit <= 0 ? '#d4dfdc' : '' }}>{months}</b>
              </div>
            </div>
          </div>
          <div className="scenarios">
            <div className="caption">
              Сценарии на месяц <span>Цена подписки {money(m.price)}</span>
            </div>
            <div className="row head">
              <span>Сценарий</span>
              <span>Чел.</span>
              <span>Выручка, ₽</span>
              <span>Расходы, ₽</span>
              <span>Прибыль, ₽</span>
            </div>
            {rows.map((r) => (
              <button
                key={r.name}
                aria-pressed={m.people === r.people && m.cost === r.cost}
                className="row"
                onClick={() => set({ ...m, people: r.people, cost: r.cost })}
              >
                <span>{r.name}</span>
                <span>{fmt(r.people)}</span>
                <span>{fmt(r.revenue)}</span>
                <span>{fmt(r.cost)}</span>
                <span style={{ color: r.profit < 0 ? '#d4dfdc' : 'var(--green)' }}>
                  {fmt(r.profit)}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
