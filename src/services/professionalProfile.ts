import { supabase } from '../lib/supabase'
import type { Gender } from './auth'

export type ProfessionalProfile = {
  id: string
  name: string
  avatarUrl: string | null
  gender: Gender
  crp: string
  crpState: string
  bio: string
  modality: 'online' | 'presencial' | 'ambos'
  price: number
  experience: number
  specialties: string[]
}

const selection = `
  id, crp, estado_crp, biografia, modalidade, valor_consulta, anos_experiencia,
  perfis!psicologos_perfil_id_fkey(nome, foto_url, genero),
  psicologo_especialidades(especialidades(nome))
`

function mapProfile(data:any): ProfessionalProfile {
  const profile = Array.isArray(data.perfis) ? data.perfis[0] : data.perfis
  return {
    id: data.id,
    name: profile?.nome ?? '',
    avatarUrl: profile?.foto_url ?? null,
    gender: profile?.genero ?? 'nao_informar',
    crp: data.crp,
    crpState: data.estado_crp,
    bio: data.biografia ?? '',
    modality: data.modalidade,
    price: Number(data.valor_consulta ?? 0),
    experience: Number(data.anos_experiencia ?? 0),
    specialties: (data.psicologo_especialidades ?? [])
      .map((item:any)=>Array.isArray(item.especialidades)?item.especialidades[0]?.nome:item.especialidades?.nome)
      .filter(Boolean),
  }
}

async function ensureProfessionalRow() {
  const { data:{user} } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  await supabase.rpc('garantir_meu_perfil')

  const name = user.user_metadata?.nome || user.email?.split('@')[0] || 'Profissional'
  const crp = user.user_metadata?.crp || `CRP-${user.id.slice(0,8)}`
  const crpState = user.user_metadata?.estado_crp || 'Não informado'
  const bio = user.user_metadata?.biografia || ''
  const modality = user.user_metadata?.modalidade || 'online'
  const price = Number(user.user_metadata?.valor_consulta || 0)
  const gender = user.user_metadata?.genero === 'mulher' || user.user_metadata?.genero === 'homem' ? user.user_metadata.genero : 'nao_informar'

  await supabase
    .from('perfis')
    .upsert({ id:user.id, nome:name, tipo_usuario:'psicologo', genero:gender }, { onConflict:'id' })

  const { data:existing, error:existingError } = await supabase
    .from('psicologos')
    .select('id')
    .eq('perfil_id', user.id)
    .maybeSingle()

  if (existingError) throw existingError
  if (existing) return existing.id as string

  const { data:created, error:createError } = await supabase
    .from('psicologos')
    .insert({
      perfil_id:user.id,
      crp,
      estado_crp:crpState,
      biografia:bio,
      modalidade:modality,
      valor_consulta:price,
      anos_experiencia:0,
      perfil_ativo:true,
    })
    .select('id')
    .single()

  if (createError) throw createError
  return created.id as string
}

export async function getOwnProfessionalProfile(): Promise<ProfessionalProfile> {
  const { data:{user} } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  await ensureProfessionalRow()

  const { data, error } = await supabase
    .from('psicologos')
    .select(selection)
    .eq('perfil_id', user.id)
    .maybeSingle()

  if (error) throw error
  if (!data) throw new Error('Não foi possível criar ou carregar o perfil profissional.')

  return mapProfile(data)
}

export async function saveProfessionalProfile(profile:ProfessionalProfile){
  const { data:{user} } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  await ensureProfessionalRow()

  const { error:profileError } = await supabase
    .from('perfis')
    .update({ nome:profile.name, tipo_usuario:'psicologo', genero:profile.gender })
    .eq('id',user.id)
  if (profileError) throw profileError

  const { error:psychError } = await supabase.from('psicologos').update({
    crp:profile.crp,
    estado_crp:profile.crpState,
    biografia:profile.bio,
    modalidade:profile.modality,
    valor_consulta:profile.price,
    anos_experiencia:profile.experience,
    perfil_ativo:true,
  }).eq('id',profile.id)
  if (psychError) throw psychError

  const { data:specialties,error:specialtyError } = await supabase
    .from('especialidades')
    .select('id,nome')
    .in('nome',profile.specialties.length?profile.specialties:['__nenhuma__'])
  if (specialtyError) throw specialtyError

  const { error:deleteError } = await supabase
    .from('psicologo_especialidades')
    .delete()
    .eq('psicologo_id',profile.id)
  if (deleteError) throw deleteError

  if (specialties?.length) {
    const { error:insertError } = await supabase
      .from('psicologo_especialidades')
      .insert(specialties.map(item=>({psicologo_id:profile.id,especialidade_id:item.id})))
    if (insertError) throw insertError
  }
}

export async function uploadProfessionalAvatar(file:File){
  const { data:{user} } = await supabase.auth.getUser()
  if (!user) throw new Error('Usuário não autenticado.')

  await ensureProfessionalRow()

  const extension=file.name.split('.').pop()?.toLowerCase()||'jpg'
  const path=`${user.id}/perfil-${Date.now()}.${extension}`
  const { error } = await supabase.storage.from('avatars').upload(path,file,{upsert:true})
  if (error) throw error

  const { data } = supabase.storage.from('avatars').getPublicUrl(path)
  const { error:updateError } = await supabase.from('perfis').update({foto_url:data.publicUrl}).eq('id',user.id)
  if (updateError) throw updateError

  const { error:publishError } = await supabase.from('psicologos').update({perfil_ativo:true}).eq('perfil_id',user.id)
  if (publishError) throw publishError

  return data.publicUrl
}
