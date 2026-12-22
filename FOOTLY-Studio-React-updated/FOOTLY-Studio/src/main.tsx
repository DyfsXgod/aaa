import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react'
import {
  ChevronLeft,
  ChevronRight,
  Maximize,
  Minimize,
  LayoutGrid,
  X,
  FileDown,
  NotebookText,
} from 'lucide-react'
import { printing, titles, notes, shot, screens, ease } from './common'
import {
  Cover,
  Problem,
  Solution,
  Product,
  Filters,
  Insights,
  Saved,
  Plans,
  Tech,
  End,
  Footer,
} from './Pitch'
import { Stack, Architecture } from './System'
import { Finance } from './Finance'
import { initial } from './model'
import './style.css'

type Modal = 'arch' | 'stack' | 'menu' | 'notes' | number | null
const ratio = () => Math.min(innerWidth / 1600, innerHeight / 900)
const readHash = () =>
  Math.max(0, Math.min(titles.length - 1, (Number.parseInt(location.hash.slice(1)) || 1) - 1))
const pad = (n: number) => String(n).padStart(2, '0')
function Show() {
  const [page, setPage] = useState(readHash)
  const [part, setPart] = useState(1)
  const [scale, resize] = useState(ratio),
    [full, setFull] = useState(false)
  const [popup, pop] = useState<Modal>(null),
    [model, setModel] = useState(initial)
  const [direction, dir] = useState(1)
  const start = useRef<number | null>(null),
    reduce = useReducedMotion()
  const [message, setMessage] = useState('')
  function go(i: number) {
    pop(null)
    const n = Math.min(titles.length - 1, Math.max(0, i))
    dir(n > page ? 1 : -1)
    setPage(n)
    if (location.hash !== '#' + (n + 1)) location.hash = String(n + 1)
  }
  function fullscreen() {
    const fail = () => {
      setMessage('Для полного экрана откройте файл в браузере и нажмите F11')
      setTimeout(() => setMessage(''), 4000)
    }
    if (document.fullscreenElement) document.exitFullscreen().catch(fail)
    else if (document.documentElement.requestFullscreen)
      document.documentElement.requestFullscreen().catch(fail)
    else fail()
  }
  function toggle(type: Modal) {
    pop(popup === type ? null : type)
  }
  function step(diff: number) {
    if (popup === 'arch' || popup === 'stack') pop(popup === 'arch' ? 'stack' : 'arch')
    else if (typeof popup === 'number') pop((popup + diff + screens.length) % screens.length)
    else go(page + diff)
  }
  async function exportPDF() {
    pop(null)
    await document.fonts.ready
    await Promise.all([...document.images].map((img) => img.decode().catch(() => {})))
    window.print()
  }
  useEffect(() => {
    const fit = () => resize(ratio()),
      check = () => setFull(Boolean(document.fullscreenElement))
    const hash = () => {
      if (readHash() !== page) go(readHash())
    }
    const keys = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.altKey || e.metaKey) return
      if (e.key === 'Escape') {
        pop(null)
        return
      }
      if (e.code === 'KeyF') fullscreen()
      else if (e.code === 'KeyN') toggle('notes')
      else if (e.code === 'KeyM') toggle('menu')
      else if (e.key === 'Home') go(0)
      else if (e.key === 'End') go(titles.length - 1)
      else if (
        ['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) ||
        (e.code === 'Space' && !(e.target instanceof HTMLButtonElement))
      )
        step(1)
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) step(-1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', keys)
    window.addEventListener('resize', fit)
    window.addEventListener('hashchange', hash)
    document.addEventListener('fullscreenchange', check)
    return () => {
      window.removeEventListener('keydown', keys)
      window.removeEventListener('resize', fit)
      window.removeEventListener('hashchange', hash)
      document.removeEventListener('fullscreenchange', check)
    }
  })
  const slides = [
    <Cover />,
    <Problem />,
    <Solution open={pop} />,
    <Product open={pop} />,
    <Filters open={pop} />,
    <Insights open={pop} />,
    <Saved open={pop} />,
    <Plans />,
    <Finance m={model} set={setModel} />,
    <Tech />,
    <End open={pop} />,
  ]
  return (
    <>
      <main
        style={{ transform: 'translate(-50%, -50%) scale(' + scale + ')' }}
        onTouchStart={(e) => {
          start.current = e.target instanceof HTMLInputElement ? null : e.touches[0].clientX
        }}
        onTouchEnd={(e) => {
          if (start.current !== null) {
            const dx = e.changedTouches[0].clientX - start.current
            if (Math.abs(dx) > 55) step(dx > 0 ? -1 : 1)
          }
          start.current = null
        }}
      >
        <div inert={popup !== null}>
          <AnimatePresence mode="wait" custom={direction}>
            <motion.article
              key={page}
              className={'page s' + (page + 1)}
              custom={direction}
              initial={reduce ? false : { opacity: 0, x: direction * 54, scale: 1.022 }}
              animate={{ opacity: 1, x: 0, scale: 1, transition: { duration: 0.54, ease } }}
              variants={{
                gone: (d: number) => ({
                  opacity: 0,
                  x: reduce ? 0 : -d * 25,
                  transition: { duration: reduce ? 0 : 0.14 },
                }),
              }}
              exit="gone"
            >
              {slides[page]}
              <Footer index={page} />
            </motion.article>
          </AnimatePresence>
          <nav>
            <button title="Все слайды (M)" onClick={() => toggle('menu')}>
              <LayoutGrid />
            </button>
            <div className="num" aria-live="polite">
              {pad(page + 1)} <span>/ {titles.length}</span>
            </div>
            <div className="progress">
              {titles.map((t, i) => (
                <button
                  key={i}
                  title={i + 1 + '. ' + t}
                  onClick={() => go(i)}
                  className={i <= page ? 'done' : ''}
                  aria-current={i === page ? 'step' : undefined}
                >
                  <i />
                </button>
              ))}
            </div>
            <button title="Заметки к выступлению (N)" onClick={() => toggle('notes')}>
              <NotebookText />
            </button>
            <button title="Печать или сохранение в PDF" onClick={exportPDF}>
              <FileDown /> PDF
            </button>
            <button title="Полноэкранный режим (F)" onClick={fullscreen}>
              {full ? <Minimize /> : <Maximize />}
            </button>
            <button
              className="prev"
              title="Предыдущий слайд"
              onClick={() => go(page - 1)}
              disabled={!page}
            >
              <ChevronLeft />
            </button>
            <button
              className="next"
              title="Следующий слайд"
              onClick={() => go(page + 1)}
              disabled={page === titles.length - 1}
            >
              <ChevronRight />
            </button>
          </nav>
        </div>
        {message && <div className="alert">{message}</div>}
        {popup !== null && (
          <div role="dialog" aria-modal="true" className="overlay" onClick={() => pop(null)}>
            <button autoFocus className="close" title="Закрыть (Esc)" onClick={() => pop(null)}>
              <X />
            </button>
            {popup === 'arch' || popup === 'stack' ? (
              <div className="page extra" onClick={(e) => e.stopPropagation()}>
                {popup === 'arch' ? <Architecture selected={part} onPick={setPart} /> : <Stack />}
                <div className="more">
                  <button onClick={() => pop('menu')}>К содержанию</button>
                  <button onClick={() => step(1)}>
                    {popup === 'arch' ? 'Технологии' : 'Архитектура'} <ChevronRight />
                  </button>
                </div>
              </div>
            ) : typeof popup === 'number' ? (
              <div className="zoom" onClick={(e) => e.stopPropagation()}>
                <button title="Назад" onClick={() => step(-1)}>
                  <ChevronLeft size={38} />
                </button>
                <div>
                  <img src={shot(screens[popup][0])} alt={screens[popup][1]} />
                  <p>{screens[popup][1]} / Демоданные FOOTLY</p>
                </div>
                <button title="Вперёд" onClick={() => step(1)}>
                  <ChevronRight size={38} />
                </button>
              </div>
            ) : (
              <div className="dialog" onClick={(e) => e.stopPropagation()}>
                {popup === 'menu' ? (
                  <>
                    <h2>Слайды</h2>
                    <section>
                      {titles.map((t, i) => (
                        <button key={t} aria-current={i === page} onClick={() => go(i)}>
                          <span>{pad(i + 1)}</span>
                          {t}
                        </button>
                      ))}
                      <button onClick={() => pop('arch')}>
                        <span>+</span>Архитектура и технологии
                      </button>
                    </section>
                    <p>← → Переключение слайдов　　 F Полный экран　　 N Заметки　　 Esc Закрыть</p>
                  </>
                ) : (
                  <>
                    <span className="eyebrow">Заметки к выступлению / {pad(page + 1)}</span>
                    <h2>{titles[page]}</h2>
                    <p>{notes[page][0]}</p>
                    <small>Источник</small>
                    <p className="ref">{notes[page][1]}</p>
                  </>
                )}
              </div>
            )}
          </div>
        )}
      </main>
      <div className="paper" aria-hidden="true">
        <printing.Provider value={true}>
          <MotionConfig reducedMotion="always">
            {slides.map((slide, i) => (
              <article key={i} className={'page s' + (i + 1)}>
                {slide}
                <Footer index={i} />
              </article>
            ))}
          </MotionConfig>
        </printing.Provider>
      </div>
    </>
  )
}
createRoot(document.getElementById('root')!).render(
  <MotionConfig reducedMotion="user">
    <Show />
  </MotionConfig>,
)
