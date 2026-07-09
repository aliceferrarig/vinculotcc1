import { supabase } from '../lib/supabase'

// Pagamento simulado da consulta. Só funciona depois que o
// psicólogo aceita (status = 'confirmado') — regra imposta no banco.
export async function payForAppointment(appointmentId: string, last4: string, brand: string): Promise<string> {
  const { data, error } = await supabase.rpc('pagar_consulta', {
    p_agendamento_id: appointmentId,
    p_ultimos4: last4,
    p_bandeira: brand,
  })
  if (error) throw error
  return data as string
}

export type Payment = {
  id: string
  type: 'consulta' | 'assinatura'
  amount: number
  last4: string | null
  brand: string | null
  createdAt: string
}

export async function getPayments(): Promise<Payment[]> {
  const { data, error } = await supabase
    .from('pagamentos')
    .select('id, tipo, valor, ultimos4, bandeira, created_at')
    .order('created_at', { ascending: false })
  if (error) throw error
  return (data ?? []).map(row => ({
    id: row.id,
    type: row.tipo,
    amount: Number(row.valor),
    last4: row.ultimos4,
    brand: row.bandeira,
    createdAt: row.created_at,
  }))
}
