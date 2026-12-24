import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { configured, supabase } from './lib/supabase'
import { useData } from './lib/useData'
import { useRecorder } from './lib/useRecorder'
import { strings } from './lib/i18n'
import Auth from './components/Auth'
import Capture from './components/Capture'
import { ProjectList, History } from './components/ItemTree'
import SettingsView from './components/SettingsView'
import { Icon } from './components/icons'
import { Spinner, ToastProvider } from './components/ui'

type Tab = 'dump' | 'projects' | 'history' | 'settings'

// #voice in the URL opens straight into recording (used by shortcuts).
function initialTab(): { tab: Tab; voice: boolean } {
  const hash = location.hash.replace('#', '')
  // Old links to the former Tasks/Ideas/Others tabs land on Projects.
  const tab = ['task', 'idea', 'other'].includes(hash) ? 'projects' : hash
  return { tab: (['dump', 'projects', 'history', 'settings'].includes(tab) ? tab : 'dump') as Tab, voice: hash === 'voice' }
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured) return <main className="loading full"><p className="bad">{strings('auto').notConfigured}</p></main>
  if (session === undefined) return <Splash />
  if (!session) return <Auth />
  return (
    <ToastProvider>
      <Home key={session.user.id} userId={session.user.id} email={session.user.email ?? ''} />
    </ToastProvider>
  )
}

function Splash() {
  return <main className="loading full"><Spinner size={28} /></main>
}

const TABS: Tab[] = ['dump', 'projects', 'history', 'settings']

function Home({ userId, email }: { userId: string; email: string }) {
  const data = useData(userId)
  const t = strings(data.settings.language)
  const [{ tab, voice }] = useState(initialTab)
  const [current, setCurrent] = useState<Tab>(voice ? 'dump' : tab)
  const mic = useRecorder(data, t, () => setCurrent('dump'))

  useEffect(() => { history.replaceState(null, '', current === 'dump' ? location.pathname : `#${current}`) }, [current])
  useEffect(() => { if (voice) mic.start() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const reviews = data.entries.filter((e) => e.status === 'needs_review').length
  const tabButton = (id: Tab) => (
    <button key={id} aria-current={current === id ? 'page' : undefined} onClick={() => setCurrent(id)}>
      <span className="glyph">
        <Icon name={id} />
        {id === 'dump' && reviews > 0 && <b>{reviews}</b>}
      </span>
      {t[id]}
    </button>
  )

  return (
    <div className="shell">
      <main key={current} className="page">
        <h1>{t[current]}</h1>
        {!data.loaded && <div className="loading"><Spinner size={28} /></div>}
        {current === 'dump' && data.loaded && !data.settings.gemini_api_key && (
          <div className="card bright">
            <h2>{t.keyNeededTitle}</h2>
            <p className="sub">{t.keyNeededBody}</p>
            <button className="btn main wide" onClick={() => setCurrent('settings')}>{t.openSettings}</button>
          </div>
        )}
        {current === 'dump' && <Capture data={data} t={t} mic={mic} />}
        {current === 'projects' && data.loaded && <ProjectList data={data} t={t} />}
        {current === 'history' && data.loaded && <History data={data} t={t} />}
        {current === 'settings' && data.loaded && <SettingsView data={data} t={t} email={email} />}
      </main>
      <div className="dock">
        <nav>
          {TABS.slice(0, 2).map(tabButton)}
          <button className="mic" disabled={mic.uploading} aria-label={mic.recording ? t.stopAndSend : t.record} title={mic.recording ? t.stopAndSend : t.record} {...mic.button}>
            {mic.recording ? <span className="stop" /> : mic.uploading ? <Spinner size={22} /> : <Icon name="mic" size={26} />}
          </button>
          {TABS.slice(2).map(tabButton)}
        </nav>
      </div>
    </div>
  )
}
