import { Filter, LoaderCircle, Search, Sparkles, TrendingUp, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PsychologistCard } from '../../components/PsychologistCard'
import { Badge, Button, Card, Input } from '../../components/ui'
import { buscarPsicologos, type ListedPsychologist } from '../../services/psychologists'
import { useCurrentProfile } from '../../hooks/useCurrentProfile'

const MODES=['Todas','Online','Presencial']
const PRICES=[
  {label:'Qualquer preço',min:0,max:Infinity},
  {label:'Até R$ 150',min:0,max:150},
  {label:'R$ 151 a R$ 200',min:151,max:200},
  {label:'Acima de R$ 200',min:201,max:Infinity},
]

export function Discovery(){
  const [query,setQuery]=useState(''); const [filter,setFilter]=useState('Todos'); const navigate=useNavigate()
  const profile=useCurrentProfile()
  const [professionals,setProfessionals]=useState<ListedPsychologist[]>([]); const [loading,setLoading]=useState(true); const [error,setError]=useState('')
  const [showFilters,setShowFilters]=useState(false)
  const [mode,setMode]=useState('Todas')
  const [priceIndex,setPriceIndex]=useState(0)
  useEffect(()=>{buscarPsicologos().then(setProfessionals).catch(exception=>{console.error('[Descobrir] falha ao carregar psicólogos:',exception);setError('Não foi possível carregar os profissionais.')}).finally(()=>setLoading(false))},[])
  const filtered=useMemo(()=>{
    const price=PRICES[priceIndex]
    return professionals.filter(p=>{
      const textOk=(p.name+' '+p.specialties.join(' ')).toLowerCase().includes(query.toLowerCase())
      const specialtyOk=filter==='Todos'||p.specialties.includes(filter)
      const modeOk=mode==='Todas'
        ||(mode==='Online'&&p.mode.toLowerCase().includes('online'))
        ||(mode==='Presencial'&&p.mode.toLowerCase().includes('presencial'))
      const priceOk=p.price>=price.min&&p.price<=price.max
      return textOk&&specialtyOk&&modeOk&&priceOk
    })
  },[query,filter,professionals,mode,priceIndex])
  const activeFilters=(mode!=='Todas'?1:0)+(priceIndex!==0?1:0)
  function clearFilters(){setMode('Todas');setPriceIndex(0)}
  return <div className="mx-auto max-w-7xl"><p className="eyebrow">Descobrir</p><h1 className="mt-2 text-3xl font-semibold text-sage-700 sm:text-4xl">Que bom te ver por aqui{profile?.name?`, ${profile.name.split(' ')[0]}`:''}!</h1><p className="mt-2 text-sage-600">Explore profissionais e descubra o vínculo certo para você.</p>
    <div className="mt-7 flex flex-col gap-3 sm:flex-row"><div className="flex-1"><Input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar por nome, especialidade ou palavra-chave..." icon={<Search size={18}/>}/></div><Button variant="outline" onClick={()=>setShowFilters(open=>!open)}><Filter size={17}/>Filtros{activeFilters>0&&<span className="ml-1 grid h-5 w-5 place-items-center rounded-full bg-sage-600 text-[11px] text-white">{activeFilters}</span>}</Button></div>
    {showFilters&&<Card className="mt-3 flex flex-wrap items-end gap-4 p-4">
      <label className="text-sm"><span className="mb-1 block font-medium text-sage-700">Modalidade</span>
        <select value={mode} onChange={e=>setMode(e.target.value)} className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm outline-none focus:border-sage-500 dark:border-white/15 dark:bg-[#12201b] dark:text-sage-100">{MODES.map(option=><option key={option}>{option}</option>)}</select>
      </label>
      <label className="text-sm"><span className="mb-1 block font-medium text-sage-700">Preço por sessão</span>
        <select value={priceIndex} onChange={e=>setPriceIndex(Number(e.target.value))} className="rounded-xl border border-sage-200 bg-white px-3 py-2 text-sm outline-none focus:border-sage-500 dark:border-white/15 dark:bg-[#12201b] dark:text-sage-100">{PRICES.map((option,index)=><option key={option.label} value={index}>{option.label}</option>)}</select>
      </label>
      {activeFilters>0&&<button onClick={clearFilters} className="flex items-center gap-1 pb-2 text-xs font-semibold text-sage-600 underline"><X size={13}/>Limpar</button>}
    </Card>}
    <Card className="relative mt-5 overflow-hidden bg-gradient-to-r from-white to-sage-100 p-6 dark:from-white/[0.06] dark:to-sage-500/10"><div className="relative flex flex-col items-start justify-between gap-5 sm:flex-row sm:items-center"><div className="flex items-center gap-4"><span className="grid h-12 w-12 place-items-center rounded-full bg-sage-100 text-sage-700"><Sparkles/></span><div><h2 className="font-semibold">Encontre seu vínculo ideal</h2><p className="text-sm text-sage-600">Responda algumas perguntas e receba recomendações personalizadas.</p></div></div><Button onClick={()=>navigate('/cliente/triagem')}>Iniciar triagem <span>→</span></Button></div></Card>
    <section className="mt-8"><div className="flex items-center justify-between"><h2 className="flex items-center gap-2 text-lg font-semibold"><TrendingUp size={19}/>Especialidades mais buscadas</h2></div><div className="scrollbar-none mt-4 flex gap-2 overflow-x-auto pb-2">{['Todos','Ansiedade','Relacionamentos','Autoestima','TDAH','Burnout','Depressão','Luto'].map(s=><button key={s} onClick={()=>setFilter(s)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm ${filter===s?'bg-sage-600 text-white':'bg-white text-sage-700 dark:bg-white/10 dark:text-sage-200'}`}>{s}</button>)}</div></section>
    <section className="mt-8"><div className="mb-4 flex items-center justify-between"><div><Badge>Ranking da comunidade</Badge><h2 className="mt-2 text-xl font-semibold">Psicólogos mais procurados</h2><p className="mt-1 text-sm text-sage-500">Perfis reais cadastrados pelos profissionais na plataforma.</p></div>{!loading&&<span className="text-sm text-sage-500">{filtered.length} encontrados</span>}</div>{loading?<Card className="flex min-h-48 items-center justify-center"><LoaderCircle className="animate-spin text-sage-500"/></Card>:error?<Card className="p-10 text-center"><h3 className="font-semibold">Não conseguimos carregar os profissionais</h3><p className="mt-2 text-sm text-sage-500">{error}</p></Card>:filtered.length?<div className="grid gap-4 xl:grid-cols-2">{filtered.map(p=><PsychologistCard key={p.id} person={p}/>)}</div>:<Card className="p-10 text-center"><Search className="mx-auto text-sage-300" size={36}/><h3 className="mt-4 font-semibold">Nenhum psicólogo cadastrado</h3><p className="mt-2 text-sm text-sage-500">Quando os profissionais concluírem o cadastro, seus perfis aparecerão aqui.</p></Card>}</section>
  </div>
}
