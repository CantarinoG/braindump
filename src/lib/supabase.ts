import { createClient, type SupportedStorage } from '@supabase/supabase-js'
import { Capacitor, registerPlugin } from '@capacitor/core'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** The Supabase project is shared with the other Habitlock apps, so everything of braindump's is named after it. */
export const SCHEMA = 'braindump'
export const BUCKET = 'braindump-captures'
export const ORGANIZER = 'braindump-process-entry'

export const configured = Boolean(url && key)

// On Android the session lives in native storage, shared with the home screen widget. Both sides
// read the latest tokens from it, so a refresh by one never invalidates the other.
interface NativeSession {
  configure(o: { url: string; anonKey: string }): Promise<void>
  getItem(o: { key: string }): Promise<{ value: string | null }>
  setItem(o: { key: string; value: string }): Promise<void>
  removeItem(o: { key: string }): Promise<void>
}

const native = Capacitor.isNativePlatform() ? registerPlugin<NativeSession>('NativeSession') : null

const storage: SupportedStorage | undefined = native
  ? {
      getItem: async (k) => (await native.getItem({ key: k })).value,
      setItem: (k, value) => native.setItem({ key: k, value }),
      removeItem: (k) => native.removeItem({ key: k }),
    }
  : undefined

/**
 * Who is signed in on this device, read straight from storage. supabase-js reports nobody when the
 * login needs renewing and there is no connection, although the login itself is still good.
 */
export async function savedUser(): Promise<{ id: string; email: string } | null> {
  try {
    const name = `sb-${new URL(url!).hostname.split('.')[0]}-auth-token`
    const user = JSON.parse((await (storage ?? localStorage).getItem(name)) ?? 'null')?.user
    return user?.id ? { id: user.id, email: user.email ?? '' } : null
  } catch { return null }
}

if (native && url && key) native.configure({ url, anonKey: key })

export const supabase = createClient(url ?? 'http://localhost', key ?? 'missing', {
  db: { schema: SCHEMA },
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: !native, storage },
})
