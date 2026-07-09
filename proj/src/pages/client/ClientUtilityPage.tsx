import { CalendarDays, Camera, Heart, LoaderCircle, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PsychologistCard } from '../../components/PsychologistCard'
import { Button, Card, EmptyState, Input, Modal } from '../../components/ui'
import { createReview, getClientAppointments, getClientProfile, getFavorites, saveClientProfile, type ClientAppointment } from '../../services/clientData'
import { GENDER_OPTIONS, type Gender } from '../../services/auth'
import type { ListedPsychologist } from '../../services/psychologists'
import { uploadProfilePhoto } from '../../services/profilePhoto'
import placeholderAvatar from '../../assets/avatar-placeholder.svg'
import { PhotoAdjuster } from '../../components/PhotoAdjuster'
import { ChatPage } from '../../components/ChatPage'
import { CheckoutModal } from '../../components/CheckoutModal'
import { payForAppointment } from '../../services/payments'

export function ClientUtilityPage({type}:{type:'favoritos'|'agendamentos'|'mensagens'|'perfil'}){
  if(type==='favoritos')return <FavoritesPage/>
  if(type==='agendamentos')return <AppointmentsPage/>
  if(type==='mensagens')return <MessagesPage/>
  return <ProfilePage/>
}

function FavoritesPage(){
  const [items,setItems]=useState<ListedPsychologist[]>([]);const [loading,setLoading]=useState(true);const navigate=useNavigate()
  useEffect(()=>{getFavorites().then(setItems).catch(()=>setItems([])).finally(()=>setLoading(false))},[])
  return <div className="mx-auto max-w-5xl"><h1 className="text-3xl font-semibold">Seus favoritos</h1><p className="mt-2 text-sage-600">Profissionais que você salvou para ver depois.</p>{loading?<LoaderCircle className="mx-auto mt-20 animate-spin text-sage-500"/>:items.length?<div className="mt-6 grid gap-4 lg:grid-cols-2">{items.map(person=><PsychologistCard key={person.id} person={person} initialFavorite/>)}</div>:<div className="mt-6"><EmptyState icon={<Heart/>} title="Nenhum favorito ainda" text="Salve profissionais interessantes para encontrá-los rapidamente." action={<Button onClick={()=>navigate('/cliente/descobrir')}>Ver mais procurados</Button>}/></div>}</div>
}

function AppointmentsPage(){
  const [items,setItems]=useState<ClientAppointment[]>([]);const [loading,setLoading]=useState(true);const [reviewing,setReviewing]=useState<ClientAppointment|null>(null);const [paying,setPaying]=useState<ClientAppointment|null>(null);const [rating,setRating]=useState(5);const [comment,setComment]=useState('');const navigate=useNavigate()
  const [loadError,setLoadError]=useState('')
  async function refresh(){setItems(await getClientAppointments())}
  useEffect(()=>{refresh().catch(exception=>{console.error('[Agendamentos]',exception);setLoadError(exception instanceof Error?exception.message:'Não foi possível carregar seus agendamentos.')}).finally(()=>setLoading(false))},[])
  async function submitReview(){if(!reviewing)return;await createReview(reviewing,rating,comment);setReviewing(null);setComment('');await refresh()}
  async function confirmPayment(card:{last4:string;brand:string}){if(!paying)return;await payForAppointment(paying.id,card.last4,card.brand);await refresh()}
  return <div className="mx-auto max-w-4xl"><h1 className="text-3xl font-semibold">Seus agendamentos</h1>{loading?<LoaderCircle className="mx-auto mt-20 animate-spin text-sage-500"/>:loadError?<Card className="mt-6 p-10 text-center"><h3 className="font-semibold">Não foi possível carregar</h3><p className="mt-2 text-sm text-sage-500">{loadError}</p></Card>:items.length?<div className="mt-6 space-y-4">{items.map(item=><Card key={item.id} className="flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center"><div className="flex items-center gap-4"><img src={item.psychologist.image} className="h-16 w-16 rounded-full object-cover object-top"/><div><h2 className="font-semibold">{item.psychologist.name}</h2><p className="text-sm text-sage-500">{new Date(`${item.date}T12:00:00`).toLocaleDateString('pt-BR')} · {item.time}</p><p className="text-xs capitalize text-sage-500">Consulta {item.mode} · {item.status}</p>{item.status==='confirmado'&&<p className={`mt-1 text-xs font-semibold ${item.paid?'text-sage-600':'text-amber-600'}`}>{item.paid?'Pagamento confirmado':`Pagamento pendente · R$ ${item.price.toFixed(2).replace('.',',')}`}</p>}</div></div><div className="flex gap-2">{item.status==='confirmado'&&!item.paid&&<Button onClick={()=>setPaying(item)}>Pagar consulta</Button>}{item.status==='concluido'&&!item.reviewed&&<Button onClick={()=>setReviewing(item)}>Avaliar</Button>}<Button variant="outline" onClick={()=>navigate(`/cliente/psicologos/${item.psychologist.id}`)}>Ver profissional</Button></div></Card>)}</div>:<div className="mt-6"><EmptyState icon={<CalendarDays/>} title="Nenhuma consulta agendada" text="Quando você solicitar uma sessão, ela aparecerá aqui." action={<Button onClick={()=>navigate('/cliente/descobrir')}>Encontrar psicólogo</Button>}/></div>}<Modal open={Boolean(reviewing)} onClose={()=>setReviewing(null)}><h2 className="text-2xl font-semibold">Avaliar consulta</h2><p className="mt-2 text-sm text-sage-500">A avaliação ficará ligada a esta consulta concluída.</p><div className="mt-6 flex gap-2">{[1,2,3,4,5].map(value=><button key={value} onClick={()=>setRating(value)} className={`text-3xl ${value<=rating?'text-amber-400':'text-sage-200'}`}>★</button>)}</div><textarea value={comment} onChange={e=>setComment(e.target.value)} placeholder="Conte como foi sua experiência (opcional)" className="mt-5 min-h-28 w-full rounded-xl border border-sage-200 p-4"/><Button full className="mt-5" onClick={submitReview}>Enviar avaliação</Button></Modal>
  <CheckoutModal open={Boolean(paying)} onClose={()=>setPaying(null)} title="Pagamento da consulta" description={paying?`Sessão com ${paying.psychologist.name}`:''} amount={paying?.price??0} onConfirm={confirmPayment}/></div>
}

function MessagesPage(){return <ChatPage role="cliente"/>}

function ProfilePage(){
  const [form,setForm]=useState<{name:string;email:string;phone:string;birthDate:string;avatarUrl:string;gender:Gender}>({name:'',email:'',phone:'',birthDate:'',avatarUrl:'',gender:'nao_informar'});const [loading,setLoading]=useState(true);const [saved,setSaved]=useState(false);const [uploading,setUploading]=useState(false);const [message,setMessage]=useState('');const [editingFile,setEditingFile]=useState<File|null>(null)
  useEffect(()=>{getClientProfile().then(setForm).catch(()=>setMessage('Não foi possível carregar seu perfil.')).finally(()=>setLoading(false))},[])
  async function save(){try{await saveClientProfile(form);setSaved(true);setTimeout(()=>setSaved(false),2200)}catch{setMessage('Não foi possível salvar as alterações.')}}
  async function upload(file?:File){if(!file)return;setUploading(true);setMessage('');try{const avatarUrl=await uploadProfilePhoto(file);setForm(current=>({...current,avatarUrl}));window.dispatchEvent(new Event('vinculo:profile-updated'));setMessage('Foto atualizada com sucesso.')}catch(exception){setMessage(exception instanceof Error?exception.message:'Não foi possível enviar a foto.')}finally{setUploading(false)}}
  if(loading)return <LoaderCircle className="mx-auto mt-20 animate-spin text-sage-500"/>
  return <div className="mx-auto max-w-3xl"><h1 className="text-3xl font-semibold">Seu perfil</h1><p className="mt-2 text-sage-600">Mantenha seus dados e preferências atualizados.</p><Card className="mt-6 p-6 sm:p-8"><div className="mb-8 flex flex-col items-center gap-5 border-b border-sage-100 pb-7 sm:flex-row"><div className="relative"><img src={form.avatarUrl||placeholderAvatar} alt="Sua foto de perfil" className="h-28 w-28 rounded-[30px] object-cover object-top shadow-card"/><label className="absolute -bottom-2 -right-2 grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-sage-600 text-white shadow-md hover:bg-sage-700">{uploading?<LoaderCircle className="animate-spin" size={17}/>:<Camera size={17}/>}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} className="hidden" onChange={event=>{setEditingFile(event.target.files?.[0]||null);event.target.value=''}}/></label></div><div className="text-center sm:text-left"><h2 className="font-semibold">Foto de perfil</h2><p className="mt-1 max-w-sm text-sm text-sage-500">Opcional. Você pode adicionar ou trocar sua foto quando quiser.</p><label className="mt-3 inline-flex cursor-pointer items-center text-sm font-semibold text-sage-700 underline"><input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} className="hidden" onChange={event=>{setEditingFile(event.target.files?.[0]||null);event.target.value=''}}/>{form.avatarUrl?'Trocar e ajustar foto':'Adicionar foto'}</label>{message&&<p className="mt-2 text-xs text-sage-600">{message}</p>}</div></div><div className="grid gap-5 sm:grid-cols-2"><Input label="Nome completo" value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/><Input label="E-mail" type="email" value={form.email} disabled/><Input label="Telefone" value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})}/><Input label="Data de nascimento" type="date" value={form.birthDate} onChange={e=>setForm({...form,birthDate:e.target.value})}/>
      <label className="block text-sm"><span className="mb-1.5 block font-medium text-sage-700">Gênero</span>
        <select value={form.gender} onChange={e=>setForm({...form,gender:e.target.value as Gender})} className="h-12 w-full rounded-2xl border border-sage-200 bg-white px-4 text-sm outline-none focus:border-sage-500 dark:border-white/15 dark:bg-[#12201b] dark:text-sage-100">
          {GENDER_OPTIONS.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <span className="mt-1.5 block text-xs text-sage-500">Usado apenas para melhorar suas recomendações.</span>
      </label></div><Button className="mt-7" onClick={save}><Save size={17}/>{saved?'Alterações salvas':'Salvar alterações'}</Button></Card><PhotoAdjuster file={editingFile} onCancel={()=>setEditingFile(null)} onConfirm={adjusted=>{setEditingFile(null);upload(adjusted)}}/></div>
}
