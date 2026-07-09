import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { LoaderCircle } from 'lucide-react'
import { useAuth } from '../hooks/AuthContext'
import { signOut } from '../services/auth'

function FullScreenLoader() {
  return (
    <div className="grid min-h-screen place-items-center bg-cream dark:bg-[#08110e]">
      <LoaderCircle className="animate-spin text-sage-500" size={34} />
    </div>
  )
}

export function ProtectedRoute({ role }: { role: 'cliente' | 'psicologo' }) {
  const { session, profile, loading, connectionError } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  if (loading) return <FullScreenLoader />

  // Supabase inacessível: melhor dizer isso do que redirecionar ou girar.
  if (connectionError) {
    return (
      <div className="grid min-h-screen place-items-center bg-cream p-6 dark:bg-[#08110e]">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
          <h1 className="text-xl font-semibold text-sage-700">Sem conexão com o servidor</h1>
          <p className="mt-2 text-sm text-sage-500">{connectionError}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-6 rounded-full bg-sage-600 px-6 py-2 text-sm font-semibold text-white"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    )
  }

  if (!session) {
    return <Navigate to="/entrar" replace state={{ from: location.pathname }} />
  }

  // Sessão válida, mas o perfil não pôde ser carregado. Nunca fica girando:
  // avisa e permite sair, em vez de travar a tela.
  if (!profile) {
    async function leave() {
      try { await signOut() } catch { /* ignora */ }
      navigate('/entrar')
    }
    return (
      <div className="grid min-h-screen place-items-center bg-cream p-6 dark:bg-[#08110e]">
        <div className="max-w-md rounded-3xl bg-white p-8 text-center shadow-card">
          <h1 className="text-xl font-semibold text-sage-700">Não foi possível carregar seu perfil</h1>
          <p className="mt-2 text-sm text-sage-500">
            Sua sessão está ativa, mas o perfil não foi encontrado no banco. Tente entrar novamente.
          </p>
          <button
            onClick={leave}
            className="mt-6 rounded-full bg-sage-600 px-6 py-2 text-sm font-semibold text-white"
          >
            Voltar ao login
          </button>
        </div>
      </div>
    )
  }

  if (profile.role !== role) {
    return <Navigate to={profile.role === 'cliente' ? '/cliente/descobrir' : '/psicologo/dashboard'} replace />
  }

  return <Outlet />
}
