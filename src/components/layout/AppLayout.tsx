import { useEffect, useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { Footer } from './Footer'
import { FavoritesSyncNotice } from '../favorites/FavoritesSyncNotice'
import { easeOut } from '../../lib/motion'

export function AppLayout() {
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  const reduce = useReducedMotion()

  useEffect(() => {
    setNavOpen(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  return (
    <div className="min-h-screen">
      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />

      <div className="flex min-h-screen flex-col lg:pl-[270px]">
        <TopBar onOpenNav={() => setNavOpen(true)} />

        <main className="mx-auto w-full max-w-[1560px] flex-1 px-4 pb-20 pt-8 sm:px-6 lg:px-8">
          <FavoritesSyncNotice />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={location.pathname}
              initial={reduce ? false : { opacity: 0, y: 18, scale: 0.992, filter: 'blur(8px)' }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
              exit={reduce ? { opacity: 1 } : { opacity: 0, y: -10, scale: 0.998, filter: 'blur(4px)' }}
              transition={{ duration: reduce ? 0 : 0.36, ease: easeOut }}
              style={{ willChange: reduce ? undefined : 'transform, opacity, filter' }}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>

        <Footer />
      </div>
    </div>
  )
}
