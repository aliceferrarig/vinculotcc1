import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type AuthProfile = {
  id: string
  name: string
  role: 'cliente' | 'psicologo'
  avatarUrl: string | null
}

type AuthState = {
  session: Session | null
  profile: AuthProfile | null
  loading: boolean
  /** Preenchido quando nem sequer conseguimos falar com o Supabase. */
  connectionError: string
  refresh: () => Promise<void>
}

const AuthContext = createContext<AuthState | undefined>(undefined)

async function loadProfile(userId: string): Promise<AuthProfile | null> {
  const { data, error } = await supabase
    .from('perfis')
    .select('id, nome, tipo_usuario, foto_url')
    .eq('id', userId)
    .maybeSingle()
  if (error || !data) return null
  return { id: data.id, name: data.nome, role: data.tipo_usuario, avatarUrl: data.foto_url }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<AuthProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [connectionError, setConnectionError] = useState('')

  async function refresh() {
    const { data: { user } } = await supabase.auth.getUser()
    setProfile(user ? await loadProfile(user.id) : null)
  }

  useEffect(() => {
    let active = true

    // Sem catch/finally aqui, uma falha de rede deixaria loading=true para sempre
    // e o app giraria eternamente sem mostrar erro nenhum.
    supabase.auth.getSession()
      .then(async ({ data: { session } }) => {
        if (!active) return
        setSession(session)
        setProfile(session?.user ? await loadProfile(session.user.id) : null)
      })
      .catch((exception: unknown) => {
        if (!active) return
        console.error('[Auth] falha ao obter a sessão:', exception)
        const message = exception instanceof Error ? exception.message : ''
        setConnectionError(
          /failed to fetch|network|fetch failed/i.test(message)
            ? 'Não foi possível conectar ao Supabase. Verifique sua conexão e se o projeto não está pausado.'
            : 'Não foi possível iniciar a sessão.'
        )
      })
      .finally(() => { if (active) setLoading(false) })

    // ATENÇÃO: este callback NÃO pode ser async nem chamar await no supabase.
    // O supabase-js segura um lock de auth enquanto o callback executa; qualquer
    // consulta aguardada aqui trava o signInWithPassword (spinner infinito).
    // Por isso o perfil é carregado fora do lock, via setTimeout(..., 0).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      if (!active) return
      setSession(next)

      const userId = next?.user?.id
      if (!userId) {
        setProfile(null)
        setLoading(false)
        return
      }

      setTimeout(() => {
        if (!active) return
        loadProfile(userId)
          .then(result => { if (active) setProfile(result) })
          .catch(() => { if (active) setProfile(null) })
          .finally(() => { if (active) setLoading(false) })
      }, 0)
    })

    const onProfileUpdated = () => { refresh() }
    window.addEventListener('vinculo:profile-updated', onProfileUpdated)

    return () => {
      active = false
      subscription.unsubscribe()
      window.removeEventListener('vinculo:profile-updated', onProfileUpdated)
    }
  }, [])

  return (
    <AuthContext.Provider value={{ session, profile, loading, connectionError, refresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth precisa estar dentro de <AuthProvider>.')
  return context
}
