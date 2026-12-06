import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { MobileHeader, Sidebar } from './Sidebar'

export function AppLayout() {
  const { pathname } = useLocation()
  return (
    <div className="app-enter flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader />
        <main id="main" className="mx-auto w-full max-w-[72rem] flex-1 px-4 py-6 sm:px-8 sm:py-10">
          {/* Keyed by path so each page gets a short entrance. */}
          <div key={pathname} className="page-enter">
            <Outlet />
          </div>
        </main>
      </div>
      <ScrollRestoration />
    </div>
  )
}
