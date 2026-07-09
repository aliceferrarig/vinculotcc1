import { supabase } from '../lib/supabase'

export type Notification = {
  id: string
  title: string
  description: string
  createdAt: string
  link: string
}

const READ_KEY = 'vinculo:notificacoes-lidas'

function readIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(READ_KEY) ?? '[]')
  } catch {
    return []
  }
}

export function markAllRead(ids: string[]) {
  try {
    const merged = Array.from(new Set([...readIds(), ...ids]))
    localStorage.setItem(READ_KEY, JSON.stringify(merged.slice(-200)))
  } catch {
    /* localStorage indisponível: apenas ignora */
  }
}

export function unreadCount(items: Notification[]) {
  const read = new Set(readIds())
  return items.filter(item => !read.has(item.id)).length
}

export function isRead(id: string) {
  return readIds().includes(id)
}

const formatDate = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR')

// As notificações são derivadas dos dados reais: não existe tabela própria.
// Isso mantém tudo consistente sem precisar de triggers ou jobs.
export async function getNotifications(role: 'cliente' | 'psicologo'): Promise<Notification[]> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []

  const items: Notification[] = []

  // Mensagens recebidas e ainda não lidas.
  const { data: messages } = await supabase
    .from('mensagens')
    .select('id, conteudo, created_at, remetente_id, perfis!mensagens_remetente_id_fkey(nome)')
    .eq('destinatario_id', user.id)
    .is('lida_em', null)
    .order('created_at', { ascending: false })
    .limit(5)

  for (const message of messages ?? []) {
    const sender = Array.isArray(message.perfis) ? message.perfis[0] : message.perfis
    items.push({
      id: `msg-${message.id}`,
      title: `Nova mensagem de ${sender?.nome ?? 'alguém'}`,
      description: message.conteudo.slice(0, 70),
      createdAt: message.created_at,
      link: role === 'cliente' ? `/cliente/mensagens?com=${message.remetente_id}` : `/psicologo/mensagens?com=${message.remetente_id}`,
    })
  }

  if (role === 'psicologo') {
    // Solicitações pendentes de consulta.
    const { data: pending } = await supabase
      .from('agendamentos')
      .select('id, data_consulta, hora_inicio, created_at, perfis!agendamentos_cliente_id_fkey(nome)')
      .eq('status', 'pendente')
      .order('created_at', { ascending: false })
      .limit(5)

    for (const appointment of pending ?? []) {
      const client = Array.isArray(appointment.perfis) ? appointment.perfis[0] : appointment.perfis
      items.push({
        id: `sol-${appointment.id}`,
        title: 'Nova solicitação de consulta',
        description: `${client?.nome ?? 'Um cliente'} pediu ${formatDate(appointment.data_consulta)} às ${appointment.hora_inicio.slice(0, 5)}`,
        createdAt: appointment.created_at,
        link: '/psicologo/solicitacoes',
      })
    }
  } else {
    // Consultas confirmadas que ainda não foram pagas.
    const { data: confirmed } = await supabase
      .from('agendamentos')
      .select('id, data_consulta, hora_inicio, updated_at, pago, psicologos(perfis!psicologos_perfil_id_fkey(nome))')
      .eq('cliente_id', user.id)
      .eq('status', 'confirmado')
      .order('updated_at', { ascending: false })
      .limit(5)

    for (const appointment of confirmed ?? []) {
      const psychologist = Array.isArray(appointment.psicologos) ? appointment.psicologos[0] : appointment.psicologos
      const profile = psychologist && (Array.isArray(psychologist.perfis) ? psychologist.perfis[0] : psychologist.perfis)
      items.push({
        id: `conf-${appointment.id}-${appointment.pago ? 'pago' : 'pendente'}`,
        title: appointment.pago ? 'Consulta confirmada' : 'Consulta aceita — pagamento pendente',
        description: `${profile?.nome ?? 'Seu psicólogo'} · ${formatDate(appointment.data_consulta)} às ${appointment.hora_inicio.slice(0, 5)}`,
        createdAt: appointment.updated_at,
        link: '/cliente/agendamentos',
      })
    }
  }

  return items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 8)
}
