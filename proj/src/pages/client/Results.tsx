import { CheckCircle2, Filter, HeartHandshake, LoaderCircle } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PsychologistCard } from '../../components/PsychologistCard'
import { Badge, Button, Card } from '../../components/ui'
import { buscarPsicologos, type ListedPsychologist } from '../../services/psychologists'
import { getLatestScreening, getRecommendations } from '../../services/screening'

const MODES=['Todas','Online','Presencial'] as const
const PRICES=[
  {label:'Qualquer preço',min:0,max:Infinity},
  {label:'Até R$ 150',min:0,max:150},
  {label:'R$ 151 a R$ 200',min:151,max:200},
  {label:'Acima de R$ 200',min:201,max:Infinity},
]
const SPECIALTIES=['Todas','Ansiedade','Depressão','Relacionamentos','Autoestima','TDAH','Luto','Burnout','Traumas']

export function Results(){
  const [recommended,setRecommended]=useState<ListedPsychologist[]>([])
  const [loading,setLoading]=useState(true)
  const [error,setError]=useState('')
  const [mode,setMode]=useState<typeof MODES[number]>('Todas')
  const [priceIndex,setPriceIndex]=useState(0)
  const [specialty,setSpecialty]=useState('Todas')
  const navigate=useNavigate()

  useEffect(()=>{
    async function load(){
      const triagemId=sessionStorage.getItem('vinculo:triagem-id')||await getLatestScreening()
      if(!triagemId){setRecommended([]);return}
      const [people,recommendations]=await Promise.all([buscarPsicologos(),getRecommendations(triagemId)])
      const scoreById=new Map(recommendations.map(item=>[item.psychologistId,item.compatibility]))
      // Só entram os psicólogos que a triagem recomendou.
      const ranked=people
        .filter(person=>scoreById.has(person.id))
        .map(person=>({...person,match:scoreById.get(person.id)!}))
        .sort((a,b)=>b.match-a.match)
      setRecommended(ranked)
    }
    load().catch(exception=>{console.error('[Resultados]',exception);setError('Não foi possível carregar os resultados.')}).finally(()=>setLoading(false))
  },[])

  const filtered=useMemo(()=>{
    const price=PRICES[priceIndex]
    return recommended.filter(person=>{
      const modeOk=mode==='Todas'
        ||(mode==='Online'&&person.mode.toLowerCase().includes('online'))
        ||(mode==='Presencial'&&person.mode.toLowerCase().includes('presencial'))
      const priceOk=person.price>=price.min&&person.price<=price.max
      const specialtyOk=specialty==='Todas'||person.specialties.includes(specialty)
      return modeOk&&priceOk&&specialtyOk
    })
  },[recommended,mode,priceIndex,specialty])

  const dirty=mode!=='Todas'||priceIndex!==0||specialty!=='Todas'
  function clearFilters(){setMode('Todas');setPriceIndex(0);setSpecialty('Todas')}

  const selectClass="rounded-full border border-sage-200 bg-sage-50 px-4 py-2 text-xs text-sage-700 outline-none focus:border-sage-500 dark:border-white/15 dark:bg-[#12201b] dark:text-sage-100"

  return <div className="mx-auto max-w-6xl"><div className="grid gap-5 lg:grid-cols-[1fr_320px]"><div><Badge><CheckCircle2 size={13} className="mr-1"/>Triagem concluída</Badge><h1 className="mt-3 text-4xl font-semibold leading-tight text-sage-700">Seu vínculo ideal foi encontrado</h1><p className="mt-3 max-w-xl text-sage-600">Estes profissionais correspondem às respostas que você deu na triagem.</p></div><Card className="flex items-center justify-between p-6"><div><p className="text-sm text-sage-500">Encontramos</p><strong className="text-4xl text-sage-700">{loading?'…':filtered.length}</strong><p className="text-sm text-sage-600">{filtered.length===1?'profissional compatível':'profissionais compatíveis'}</p></div><HeartHandshake size={54} strokeWidth={1.3} className="text-sage-500"/></Card></div>

    <div className="mt-7 flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 dark:bg-white/[0.06]">
      <span className="flex items-center gap-2 text-sm font-semibold"><Filter size={16}/>Filtros</span>
      <label className="sr-only" htmlFor="filtro-modalidade">Modalidade</label>
      <select id="filtro-modalidade" value={mode} onChange={e=>setMode(e.target.value as typeof MODES[number])} className={selectClass}>{MODES.map(option=><option key={option} value={option}>{option==='Todas'?'Modalidade: todas':option}</option>)}</select>
      <label className="sr-only" htmlFor="filtro-preco">Preço</label>
      <select id="filtro-preco" value={priceIndex} onChange={e=>setPriceIndex(Number(e.target.value))} className={selectClass}>{PRICES.map((option,index)=><option key={option.label} value={index}>{option.label}</option>)}</select>
      <label className="sr-only" htmlFor="filtro-especialidade">Especialidade</label>
      <select id="filtro-especialidade" value={specialty} onChange={e=>setSpecialty(e.target.value)} className={selectClass}>{SPECIALTIES.map(option=><option key={option} value={option}>{option==='Todas'?'Especialidade: todas':option}</option>)}</select>
      {dirty&&<button onClick={clearFilters} className="ml-auto px-3 text-xs font-semibold text-sage-600 underline">Limpar filtros</button>}
    </div>

    {loading?<Card className="mt-5 flex min-h-48 items-center justify-center"><LoaderCircle className="animate-spin text-sage-500"/></Card>
    :error?<Card className="mt-5 p-10 text-center"><h3 className="font-semibold">Algo deu errado</h3><p className="mt-2 text-sm text-sage-500">{error}</p></Card>
    :!recommended.length?<Card className="mt-5 p-10 text-center"><h3 className="font-semibold">Você ainda não fez a triagem</h3><p className="mt-2 text-sm text-sage-500">Responda algumas perguntas para recebermos suas recomendações.</p><Button className="mt-6" onClick={()=>navigate('/cliente/triagem')}>Fazer triagem</Button></Card>
    :filtered.length?<div className="mt-5 grid gap-4 lg:grid-cols-2">{filtered.map(person=><PsychologistCard key={person.id} person={person} showMatch/>)}</div>
    :<Card className="mt-5 p-10 text-center"><h3 className="font-semibold">Nenhum profissional com esses filtros</h3><p className="mt-2 text-sm text-sage-500">Tente ampliar a modalidade, o preço ou a especialidade.</p><Button className="mt-6" variant="outline" onClick={clearFilters}>Limpar filtros</Button></Card>}
  </div>
}
