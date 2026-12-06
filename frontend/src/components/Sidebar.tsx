import { FileSearch, FileStack, FilePenLine, GitCompareArrows, LayoutGrid, Mail, Menu, Plus, ScanSearch, Settings, Target, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { cx } from '../lib/format'
import { useAccount } from '../lib/account'
import { useI18n, type StringKey } from '../lib/i18n'
import { Signature } from './Signature'
import { buttonClass } from './styles'

interface NavItem {
  to: string
  label: StringKey
  icon: LucideIcon
  end?: boolean
}
const GROUPS: { label: StringKey | null; items: NavItem[] }[] = [
  {
    label: null,
    items: [
      { to: '/', label: 'nav.overview', icon: LayoutGrid, end: true },
      { to: '/analyze', label: 'nav.analyze', icon: Plus },
    ],
  },
  {
    label: 'nav.groupAnalyze',
    items: [
      { to: '/job', label: 'nav.job', icon: FileSearch },
      { to: '/reports', label: 'nav.reports', icon: FileStack },
      { to: '/compare', label: 'nav.compare', icon: GitCompareArrows },
      { to: '/ats', label: 'nav.ats', icon: ScanSearch },
    ],
  },
  {
    label: 'nav.groupBuild',
    items: [
      { to: '/builder', label: 'nav.builder', icon: FilePenLine },
      { to: '/optimize', label: 'nav.optimize', icon: Target },
      { to: '/cover-letter', label: 'nav.cover', icon: Mail },
    ],
  },
  { label: null, items: [{ to: '/settings', label: 'nav.settings', icon: Settings }] },
]
function Brand() {
  return (
    <Link to="/" className="block rounded-small" aria-label="ResumeIQ home">
      <img src="/brand/lockup-light.svg" alt="ResumeIQ" width={1909} height={526} className="h-9 w-auto" />
    </Link>
  )
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useI18n()
  return (
    <nav aria-label="Main" className="flex flex-col gap-4">
      {GROUPS.map((g, gi) => (
        <div key={gi}>
          {g.label && <p className="mb-1 px-3 text-caption font-medium tracking-wide text-foggy uppercase">{t(g.label)}</p>}
          <ul className="flex flex-col gap-0.5">
            {g.items.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cx(
                      'group relative flex h-10 items-center gap-3 rounded-small px-3 font-medium transition-colors',
                      isActive ? 'bg-light text-hof' : 'text-foggy hover:bg-light hover:text-hof',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {/* Shape cue for the current page, not color alone. */}
                      <span aria-hidden="true" className={cx('absolute inset-y-2 left-0 w-0.5 rounded-pill bg-pink transition-opacity', isActive ? 'opacity-100' : 'opacity-0')} />
                      <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} aria-hidden="true" />
                      {t(label)}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  )
}
function UserChip({ onNavigate }: { onNavigate?: () => void }) {
  const { user, loading } = useAccount()
  const { t } = useI18n()
  const initials = (user?.name ?? '?')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
  return (
    <Link to="/account" onClick={onNavigate} className="-mx-2 flex items-center gap-3 rounded-small p-2 hover:bg-light" aria-label="Account and history">
      <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-pill bg-hof text-caption font-semibold text-white">
        {initials}
      </span>
      <div className="min-w-0">
        <p className="truncate text-small font-medium">{user?.name ?? (loading ? '' : t('user.signIn'))}</p>
        {user && <p className="truncate text-caption text-foggy">{user.email}</p>}
      </div>
    </Link>
  )
}
function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto p-4">
      <div className="px-2 pt-2">
        <Brand />
      </div>
      <NavList onNavigate={onNavigate} />
      <div className="mt-auto flex flex-col gap-4">
        <div className="border-t border-border px-1 pt-4">
          <UserChip onNavigate={onNavigate} />
        </div>
        <Signature className="px-1 text-caption text-foggy" />
      </div>
    </div>
  )
}

export function Sidebar() {
  return (
    <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 border-r border-border bg-white lg:block">
      <SidebarBody />
    </aside>
  )
}

/** Top bar with a native <dialog> drawer for small screens. */
export function MobileHeader() {
  const ref = useRef<HTMLDialogElement>(null)
  const location = useLocation()

  // Close the drawer on navigation.
  useEffect(() => {
    ref.current?.close()
  }, [location.pathname])

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-white/90 px-4 backdrop-blur-md lg:hidden">
      <button type="button" className={buttonClass('ghost', 'icon')} aria-label="Open menu" onClick={() => ref.current?.showModal()}>
        <Menu size={20} aria-hidden="true" />
      </button>
      <Brand />
      <Link to="/analyze" className={buttonClass('ghost', 'icon')} aria-label="New analysis">
        <Plus size={20} aria-hidden="true" />
      </Link>

      <dialog ref={ref} className="drawer" aria-label="Menu" onClick={(e) => e.target === ref.current && ref.current?.close()}>
        <div className="relative h-full">
          <button type="button" className={buttonClass('ghost', 'icon-sm', 'absolute top-4 right-4')} aria-label="Close menu" onClick={() => ref.current?.close()}>
            <X size={18} aria-hidden="true" />
          </button>
          <SidebarBody />
        </div>
      </dialog>
    </header>
  )
}
