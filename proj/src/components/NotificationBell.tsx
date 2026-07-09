import { useEffect, useRef, useState } from 'react'
import { Bell, LoaderCircle } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getNotifications, isRead, markAllRead, unreadCount, type Notification } from '../services/notifications'

function relativeTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const minutes = Math.round(diff / 60000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `${hours} h`
  const days = Math.round(hours / 24)
  return days === 1 ? 'ontem' : `${days} dias`
}

export function NotificationBell({ role }: { role: 'cliente' | 'psicologo' }) {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notification[]>([])
  const [loading, setLoading] = useState(true)
  const [unread, setUnread] = useState(0)
  const navigate = useNavigate()
  const containerRef = useRef<HTMLDivElement>(null)

  async function load() {
    const list = await getNotifications(role)
    setItems(list)
    setUnread(unreadCount(list))
  }

  useEffect(() => {
    load().catch(() => setItems([])).finally(() => setLoading(false))
    // Atualiza de tempos em tempos, sem precisar de websocket.
    const timer = setInterval(() => { load().catch(() => {}) }, 60_000)
    return () => clearInterval(timer)
  }, [role])

  // Fecha ao clicar fora ou apertar Esc.
  useEffect(() => {
    if (!open) return
    const onClick = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function toggle() {
    const next = !open
    setOpen(next)
    if (next && items.length) {
      markAllRead(items.map(item => item.id))
      setUnread(0)
    }
  }

  function go(item: Notification) {
    setOpen(false)
    navigate(item.link)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={toggle}
        aria-label={unread ? `Notificações, ${unread} não lidas` : 'Notificações'}
        className="relative rounded-full p-2 text-sage-600 transition hover:bg-white dark:text-sage-200 dark:hover:bg-white/10"
      >
        <Bell size={19} />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-sage-100 bg-white shadow-card dark:border-white/10 dark:bg-[#12201b]">
          <header className="border-b border-sage-100 px-4 py-3 dark:border-white/10">
            <h2 className="text-sm font-semibold text-sage-700 dark:text-sage-100">Notificações</h2>
          </header>

          {loading ? (
            <div className="grid place-items-center py-10"><LoaderCircle className="animate-spin text-sage-500" size={20} /></div>
          ) : items.length ? (
            <ul className="max-h-80 overflow-auto">
              {items.map(item => (
                <li key={item.id}>
                  <button
                    onClick={() => go(item)}
                    className="flex w-full gap-3 border-b border-sage-50 px-4 py-3 text-left transition hover:bg-sage-50 last:border-0 dark:border-white/5 dark:hover:bg-white/5"
                  >
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${isRead(item.id) ? 'bg-transparent' : 'bg-sage-500'}`} />
                    <span className="min-w-0 flex-1">
                      <strong className="block text-sm font-semibold text-sage-700 dark:text-sage-100">{item.title}</strong>
                      <span className="mt-0.5 block truncate text-xs text-sage-500">{item.description}</span>
                      <span className="mt-1 block text-[11px] text-sage-400">{relativeTime(item.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="px-4 py-10 text-center text-sm text-sage-500">Nada por aqui ainda.</p>
          )}
        </div>
      )}
    </div>
  )
}
