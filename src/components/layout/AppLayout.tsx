import { Suspense, useEffect, useState } from 'react'
import { useLocation, useOutlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'
import { Footer } from './Footer'
import { FavoritesSyncNotice } from '../favorites/FavoritesSyncNotice'
import { AmbientBackdrop } from '../motion/AmbientBackdrop'
import { PageTransition } from '../motion/PageTransition'
import { SpotlightTracker } from '../motion/SpotlightTracker'
import { RouteFallback } from '../ui/RouteFallback'
import { RouteErrorBoundary } from '../ui/RouteErrorBoundary'

export function AppLayout() {
  const [navOpen, setNavOpen] = useState(false)
  const location = useLocation()
  // Resolve the route element once per location so the exiting page layer keeps
  // rendering its own page (instead of re-resolving <Outlet /> to the new route).
  const outlet = useOutlet()

  useEffect(() => {
    setNavOpen(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [location.pathname])

  return (
    <div className="relative min-h-screen overflow-x-clip">
      <AmbientBackdrop />
      <SpotlightTracker />

      <Sidebar open={navOpen} onClose={() => setNavOpen(false)} />

      <div className="flex min-h-screen flex-col lg:pl-[270px]">
        <TopBar onOpenNav={() => setNavOpen(true)} />

        <main className="relative mx-auto w-full min-w-0 max-w-[1560px] flex-1 px-3.5 pb-20 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pt-8">
          <FavoritesSyncNotice />
          <PageTransition routeKey={location.pathname}>
            <RouteErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<RouteFallback />}>{outlet}</Suspense>
            </RouteErrorBoundary>
          </PageTransition>
        </main>

        <Footer />
      </div>
    </div>
  )
}
