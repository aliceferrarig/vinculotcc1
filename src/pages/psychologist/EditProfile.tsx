import { Camera, Check, LoaderCircle, Save } from 'lucide-react'
import { useEffect, useState } from 'react'
import placeholderAvatar from '../../assets/avatar-placeholder.svg'
import { PhotoAdjuster } from '../../components/PhotoAdjuster'
import { Button, Card, Input } from '../../components/ui'
import { getOwnProfessionalProfile, saveProfessionalProfile, uploadProfessionalAvatar, type ProfessionalProfile } from '../../services/professionalProfile'

const allSpecialties = ['Ansiedade', 'Autoestima', 'Relacionamentos', 'TDAH', 'Burnout', 'Depressão', 'Luto', 'Traumas']

export function EditProfile() {
  const [profile, setProfile] = useState<ProfessionalProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [editingFile, setEditingFile] = useState<File | null>(null)

  async function load() {
    setLoading(true)
    setMessage('')
    try {
      setProfile(await getOwnProfessionalProfile())
    } catch (exception) {
      setMessage(exception instanceof Error ? exception.message : 'Não foi possível carregar o perfil.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  const set = <K extends keyof ProfessionalProfile>(key: K, value: ProfessionalProfile[K]) => setProfile(current => current ? { ...current, [key]: value } : current)
  const toggleSpecialty = (name: string) => profile && set('specialties', profile.specialties.includes(name) ? profile.specialties.filter(item => item !== name) : [...profile.specialties, name])

  async function save() {
    if (!profile) return
    setSaving(true)
    setMessage('')
    try {
      await saveProfessionalProfile(profile)
      setMessage('Alterações salvas com sucesso.')
    } catch (exception) {
      setMessage(exception instanceof Error ? exception.message : 'Não foi possível salvar as alterações.')
    } finally {
      setSaving(false)
    }
  }

  async function upload(file?: File) {
    if (!file || !profile) return
    setSaving(true)
    setMessage('')
    try {
      const url = await uploadProfessionalAvatar(file)
      set('avatarUrl', url)
      setMessage('Foto atualizada com sucesso.')
    } catch (exception) {
      setMessage(exception instanceof Error ? exception.message : 'Não foi possível enviar a foto.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <div className="grid min-h-80 place-items-center"><LoaderCircle className="animate-spin text-sage-500" size={34} /></div>
  if (!profile) return <Card className="p-10 text-center"><h1 className="text-xl font-semibold">Perfil profissional não encontrado</h1><p className="mt-2 text-sage-500">{message}</p></Card>

  return (
    <div className="mx-auto max-w-5xl">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-3xl font-semibold text-sage-700">Meu perfil</h1>
          <p className="mt-2 text-sage-600">Essas informações aparecem para os clientes na descoberta.</p>
        </div>
        {message && <span className="flex items-center gap-2 text-sm text-sage-600"><Check size={17} />{message}</span>}
      </div>

      <Card className="mt-7 p-6 sm:p-8">
        <div className="flex flex-col items-center gap-6 border-b border-sage-100 pb-7 sm:flex-row">
          <div className="relative">
            <img src={profile.avatarUrl || placeholderAvatar} alt={profile.name} className="h-32 w-32 rounded-[34px] object-cover object-top" />
            <label className="absolute -bottom-2 -right-2 cursor-pointer rounded-full bg-sage-600 p-3 text-white shadow">
              <Camera size={17} />
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={event => { setEditingFile(event.target.files?.[0] || null); event.target.value = '' }} />
            </label>
          </div>
          <div>
            <h2 className="text-xl font-semibold">{profile.name}</h2>
            <p className="text-sm text-sage-500">CRP {profile.crp}</p>
            <p className="mt-2 max-w-md text-sm text-sage-600">Uma foto clara e uma apresentação acolhedora ajudam pacientes a se sentirem seguros para dar o primeiro passo.</p>
            <button type="button" onClick={() => document.querySelector<HTMLInputElement>('#professional-photo-input')?.click()} className="mt-3 text-sm font-semibold text-sage-700 underline">Trocar e ajustar foto</button>
            <input id="professional-photo-input" type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={event => { setEditingFile(event.target.files?.[0] || null); event.target.value = '' }} />
          </div>
        </div>

        <div className="mt-7 grid gap-5 sm:grid-cols-2">
          <Input label="Nome profissional" value={profile.name} onChange={event => set('name', event.target.value)} />
          <label className="text-sm font-medium">
            Gênero
            <select value={profile.gender} onChange={event => set('gender', event.target.value as ProfessionalProfile['gender'])} className="mt-2 h-12 w-full rounded-xl border border-sage-200 bg-white px-4">
              <option value="mulher">Mulher</option>
              <option value="homem">Homem</option>
              <option value="nao_informar">Prefiro não informar</option>
            </select>
          </label>
          <Input label="CRP" value={profile.crp} onChange={event => set('crp', event.target.value)} />
          <Input label="Estado do CRP" value={profile.crpState} onChange={event => set('crpState', event.target.value)} />
          <Input label="Valor por sessão" type="number" min="0" value={profile.price} onChange={event => set('price', Number(event.target.value))} />
          <Input label="Anos de experiência" type="number" min="0" value={profile.experience} onChange={event => set('experience', Number(event.target.value))} />
          <label className="text-sm font-medium">
            Modalidade
            <select value={profile.modality} onChange={event => set('modality', event.target.value as ProfessionalProfile['modality'])} className="mt-2 h-12 w-full rounded-xl border border-sage-200 bg-white px-4">
              <option value="online">Online</option>
              <option value="presencial">Presencial</option>
              <option value="ambos">Ambos</option>
            </select>
          </label>
        </div>

        <label className="mt-5 block text-sm font-medium">Biografia profissional<textarea value={profile.bio} onChange={event => set('bio', event.target.value)} className="focus-ring mt-2 min-h-32 w-full rounded-xl border border-sage-200 p-4" /></label>
        <div className="mt-6">
          <h3 className="text-sm font-medium">Especialidades</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            {allSpecialties.map(name => <button type="button" key={name} onClick={() => toggleSpecialty(name)} className={`rounded-full border px-4 py-2 text-sm ${profile.specialties.includes(name) ? 'border-sage-500 bg-sage-100 text-sage-800' : 'border-sage-200 text-sage-500'}`}>{profile.specialties.includes(name) && '✓ '}{name}</button>)}
          </div>
        </div>
        <Button className="mt-8" disabled={saving} onClick={save}>{saving ? <LoaderCircle className="animate-spin" size={17} /> : <Save size={17} />}Salvar alterações</Button>
      </Card>
      <PhotoAdjuster file={editingFile} onCancel={() => setEditingFile(null)} onConfirm={adjusted => { setEditingFile(null); upload(adjusted) }} />
    </div>
  )
}
