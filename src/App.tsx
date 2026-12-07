import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase } from './lib/supabase'
import { useData } from './lib/useData'
import { strings } from './lib/i18n'
import type { Category } from './lib/types'
import Auth from './components/Auth'
import Capture from './components/Capture'
import { CategoryList, History } from './components/ItemTree'
import SettingsView from './components/SettingsView'
import { Icon, Logo, type IconName } from './components/icons'
import { Spinner, ToastProvider } from './components/ui'

type Tab = 'dump' | Category | 'history' | 'settings'

// #voice in the URL opens straight into recording (used by shortcuts).
function initialTab(): { tab: Tab; voice: boolean } {
  const hash = location.hash.replace('#', '')
  return { tab: (['dump', 'task', 'idea', 'other', 'history', 'settings'].includes(hash) ? hash : 'dump') as Tab, voice: hash === 'voice' }
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured) return <main className="auth"><p className="error">{strings('auto').notConfigured}</p></main>
  if (session === undefined) return <Splash />
  if (!session) return <Auth />
  return (
    <ToastProvider>
      <Home key={session.user.id} userId={session.user.id} email={session.user.email ?? ''} />
    </ToastProvider>
  )
}

function Splash() {
  return <main className="auth splash"><Logo size={72} /><Spinner size={24} /></main>
}

function Home({ userId, email }: { userId: string; email: string }) {
  const data = useData(userId)
  const t = strings(data.settings.language)
  const [{ tab, voice }] = useState(initialTab)
  const [current, setCurrent] = useState<Tab>(voice ? 'dump' : tab)

  useEffect(() => { history.replaceState(null, '', current === 'dump' ? location.pathname : `#${current}`) }, [current])

  const reviews = data.entries.filter((e) => e.status === 'needs_review').length
  // Count top-level items only: steps live inside their project's card.
  const openIds = new Set(data.items.filter((i) => i.status === 'open').map((i) => i.id))
  const count = (c: Category) => data.items.filter((i) => i.category === c && i.status === 'open' && !(i.parent_id && openIds.has(i.parent_id))).length

  const tabs: { id: Tab; label: string; icon: IconName; badge?: number }[] = [
    { id: 'dump', label: t.dump, icon: 'dump', badge: reviews },
    { id: 'task', label: t.tasks, icon: 'task', badge: count('task') },
    { id: 'idea', label: t.ideas, icon: 'idea', badge: count('idea') },
    { id: 'other', label: t.others, icon: 'other', badge: count('other') },
    { id: 'history', label: t.history, icon: 'history' },
  ]

  return (
    <div className="shell">
      <header>
        <h1>{current === 'settings' ? t.settings : tabs.find((x) => x.id === current)?.label}</h1>
        <button className="icon" aria-label={t.settings} onClick={() => setCurrent(current === 'settings' ? 'dump' : 'settings')}>
          <Icon name={current === 'settings' ? 'close' : 'settings'} size={24} />
        </button>
      </header>
      <main>
        {!data.loaded && <div className="loading"><Spinner size={24} /></div>}
        {current === 'dump' && <Capture data={data} t={t} autoRecord={voice} />}
        {(current === 'task' || current === 'idea' || current === 'other') && <CategoryList category={current} data={data} t={t} />}
        {current === 'history' && <History data={data} t={t} />}
        {current === 'settings' && data.loaded && <SettingsView data={data} t={t} email={email} />}
      </main>
      <nav>
        {tabs.map((x) => (
          <button key={x.id} className={current === x.id ? 'active' : ''} onClick={() => setCurrent(x.id)} aria-current={current === x.id ? 'page' : undefined}>
            <span className="nav-icon"><Icon name={x.icon} size={22} /></span>
            <span>{x.label}</span>
            {!!x.badge && <span className={`badge ${x.id === 'dump' ? 'alert' : ''}`}>{x.badge}</span>}
          </button>
        ))}
      </nav>
    </div>
  )
}
