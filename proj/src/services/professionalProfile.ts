import { supabase } from '../lib/supabase'
import { validateImage } from './profilePhoto'
import type { Gender } from './auth'

export type ProfessionalProfile = {
  id: string
  name: string
  avatarUrl: string | null
  crp: string
  crpState: string
  bio: string
  modality: 'online' | 'presencial' | 'ambos'
  price: number
  experience: number
  specialties: string[]
  gender: Gender
}

export async function getOwnProfessionalProfile(): Promise<ProfessionalProfile> {
  const {data:{user}}=await supabase.auth.getUser()
  if(!user)throw new Error('Usuário não autenticado.')

  const {data,error}=await supabase.from('psicologos').select(`
    id, crp, estado_crp, biografia, modalidade, valor_consulta, anos_experiencia,
    perfis!psicologos_perfil_id_fkey(nome, foto_url, genero),
    psicologo_especialidades(especialidades(nome))
  `).eq('perfil_id',user.id).single()
  if(error)throw error

  const profile=Array.isArray(data.perfis)?data.perfis[0]:data.perfis
  return {
    id:data.id,
    name:profile?.nome??'',
    avatarUrl:profile?.foto_url??null,
    crp:data.crp,
    crpState:data.estado_crp,
    bio:data.biografia??'',
    modality:data.modalidade,
    price:Number(data.valor_consulta),
    experience:data.anos_experiencia,
    specialties:(data.psicologo_especialidades??[]).map((item:any)=>Array.isArray(item.especialidades)?item.especialidades[0]?.nome:item.especialidades?.nome).filter(Boolean),
    gender:(profile?.genero??'nao_informar') as Gender,
  }
}

export async function saveProfessionalProfile(profile:ProfessionalProfile){
  const {data:{user}}=await supabase.auth.getUser()
  if(!user)throw new Error('Usuário não autenticado.')

  const {error:profileError}=await supabase.from('perfis').update({nome:profile.name,genero:profile.gender}).eq('id',user.id)
  if(profileError)throw profileError

  const {error:psychError}=await supabase.from('psicologos').update({
    crp:profile.crp,
    estado_crp:profile.crpState,
    biografia:profile.bio,
    modalidade:profile.modality,
    valor_consulta:profile.price,
    anos_experiencia:profile.experience,
  }).eq('id',profile.id)
  if(psychError)throw psychError

  const {data:specialties,error:specialtyError}=await supabase.from('especialidades').select('id,nome').in('nome',profile.specialties)
  if(specialtyError)throw specialtyError
  const {error:deleteError}=await supabase.from('psicologo_especialidades').delete().eq('psicologo_id',profile.id)
  if(deleteError)throw deleteError
  if(specialties?.length){
    const {error:insertError}=await supabase.from('psicologo_especialidades').insert(specialties.map(item=>({psicologo_id:profile.id,especialidade_id:item.id})))
    if(insertError)throw insertError
  }
}

export async function uploadProfessionalAvatar(file:File){
  validateImage(file)
  const {data:{user}}=await supabase.auth.getUser()
  if(!user)throw new Error('Usuário não autenticado.')
  const extension=file.name.split('.').pop()?.toLowerCase()||'jpg'
  const path=`${user.id}/perfil-${Date.now()}.${extension}`
  const {error}=await supabase.storage.from('avatars').upload(path,file,{upsert:true,contentType:file.type})
  if(error)throw error
  const {data}=supabase.storage.from('avatars').getPublicUrl(path)
  const {error:updateError}=await supabase.from('perfis').update({foto_url:data.publicUrl}).eq('id',user.id)
  if(updateError)throw updateError
  return data.publicUrl
}
