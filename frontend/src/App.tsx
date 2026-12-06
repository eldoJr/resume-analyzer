import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AppLayout } from './components/AppLayout'
import { LoadingScreen } from './components/LoadingScreen'
import { checkHealth } from './lib/api'
import { AccountProvider } from './lib/account'
import { AiProvider } from './lib/ai'
import { I18nProvider } from './lib/i18n'
import { ReportsProvider } from './lib/reports'
import { Account } from './pages/Account'
import { AtsCheck } from './pages/AtsCheck'
import { Builder } from './pages/Builder'
import { Compare } from './pages/Compare'
import { CoverLetter } from './pages/CoverLetter'
import { JobAnalyzer } from './pages/JobAnalyzer'
import { NewAnalysis } from './pages/NewAnalysis'
import { NotFound } from './pages/NotFound'
import { Optimize } from './pages/Optimize'
import { Overview } from './pages/Overview'
import { Report } from './pages/Report'
import { Reports } from './pages/Reports'
import { ResetPassword } from './pages/ResetPassword'
import { VerifyEmail } from './pages/VerifyEmail'
import { Settings } from './pages/Settings'

const queryClient = new QueryClient()

const router = createBrowserRouter([
  {
    element: <AppLayout />,
    children: [
      { index: true, element: <Overview /> },
      { path: 'analyze', element: <NewAnalysis /> },
      { path: 'reports', element: <Reports /> },
      { path: 'reports/:id', element: <Report /> },
      { path: 'job', element: <JobAnalyzer /> },
      { path: 'compare', element: <Compare /> },
      { path: 'ats', element: <AtsCheck /> },
      { path: 'builder', element: <Builder /> },
      { path: 'optimize', element: <Optimize /> },
      { path: 'cover-letter', element: <CoverLetter /> },
      { path: 'verify-email', element: <VerifyEmail /> },
      { path: 'reset-password', element: <ResetPassword /> },
      { path: 'account', element: <Account /> },
      { path: 'settings', element: <Settings /> },
      { path: '*', element: <NotFound /> },
    ],
  },
])

/** Must match the fade-out duration in LoadingScreen (duration-500). */
const SPLASH_EXIT_MS = 500
/** The splash stays up at least this long so the logo animation is seen, not flashed. */
const MIN_SPLASH_MS = 4000

function Shell() {
  const [minTimePassed, setMinTimePassed] = useState(false)
  const [splashGone, setSplashGone] = useState(false)
  // Warm up the API connection during the splash. The app opens either way; upload shows its own error.
  const health = useQuery({ queryKey: ['health'], queryFn: checkHealth, retry: 1, retryDelay: 800 })
  const ready = minTimePassed && !health.isPending

  useEffect(() => {
    const id = window.setTimeout(() => setMinTimePassed(true), MIN_SPLASH_MS)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    if (!ready) return
    const id = window.setTimeout(() => setSplashGone(true), SPLASH_EXIT_MS)
    return () => window.clearTimeout(id)
  }, [ready])

  return (
    <>
      {ready && <RouterProvider router={router} />}
      {!splashGone && <LoadingScreen message="Starting ResumeIQ..." leaving={ready} />}
    </>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AccountProvider>
          <ReportsProvider>
            <AiProvider>
              <Shell />
            </AiProvider>
          </ReportsProvider>
        </AccountProvider>
      </I18nProvider>
    </QueryClientProvider>
  )
}
