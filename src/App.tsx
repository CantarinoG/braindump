import { useEffect, useState } from 'react'
import { configured, savedUser, supabase } from './lib/supabase'
import { clearSaved } from './lib/cache'
import { useData } from './lib/useData'
import { useRecorder } from './lib/useRecorder'
import { fill, strings, when } from './lib/i18n'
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
  const [user, setUser] = useState<{ id: string; email: string } | null | undefined>(undefined)

  useEffect(() => {
    const signedOut = () => { clearSaved(); setUser(null) }
    // Open right away with the login kept on this device; renewing it can take long, or fail offline.
    savedUser().then((saved) => { if (saved) setUser((now) => (now === undefined ? saved : now)) })
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (session) setUser({ id: session.user.id, email: session.user.email ?? '' })
      else if (event === 'SIGNED_OUT') signedOut()
      // No session at startup: signed out for real only if the login is gone from storage too.
      else savedUser().then((saved) => (saved ? setUser(saved) : signedOut()))
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (!configured) return <main className="loading full"><p className="bad">{strings('auto').notConfigured}</p></main>
  if (user === undefined) return <Splash />
  if (!user) return <Auth />
  return (
    <ToastProvider>
      <Home key={user.id} userId={user.id} email={user.email} />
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
        {data.offline && (
          <p className="line sub notice" role="status">
            <Icon name="offline" size={18} />
            <span>{data.savedAt ? fill(t.savedCopy, { when: when(data.savedAt, data.settings.language) }) : t.noSavedCopy}</span>
          </p>
        )}
        {!data.loaded && !data.offline && <div className="loading"><Spinner size={28} /></div>}
        {current === 'dump' && data.fresh && !data.settings.gemini_api_key && (
          <div className="card bright">
            <h2>{t.keyNeededTitle}</h2>
            <p className="sub">{t.keyNeededBody}</p>
            <button className="btn main wide" onClick={() => setCurrent('settings')}>{t.openSettings}</button>
          </div>
        )}
        {current === 'dump' && <Capture data={data} t={t} mic={mic} />}
        {current === 'projects' && data.loaded && <ProjectList data={data} t={t} />}
        {current === 'history' && data.loaded && <History data={data} t={t} />}
        {current === 'settings' && (data.loaded || data.offline) && <SettingsView key={String(data.fresh)} data={data} t={t} email={email} />}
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
