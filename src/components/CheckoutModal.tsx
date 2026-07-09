import { useEffect, useState } from 'react'
import { CheckCircle2, CreditCard, LoaderCircle, Lock, ShieldAlert } from 'lucide-react'
import { Button, Modal } from './ui'

// Cartão de teste. O checkout é uma SIMULAÇÃO: nada é cobrado e
// nenhum dado de cartão sai do navegador (só os 4 últimos dígitos
// são gravados, para montar o recibo).
const TEST_CARD = '4242 4242 4242 4242'

export type CheckoutResult = { last4: string; brand: string }

const onlyDigits = (value: string) => value.replace(/\D/g, '')

function formatCardNumber(value: string) {
  return onlyDigits(value).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ')
}

function formatExpiry(value: string) {
  const digits = onlyDigits(value).slice(0, 4)
  return digits.length <= 2 ? digits : `${digits.slice(0, 2)}/${digits.slice(2)}`
}

function detectBrand(number: string) {
  const digits = onlyDigits(number)
  if (/^4/.test(digits)) return 'Visa'
  if (/^5[1-5]/.test(digits)) return 'Mastercard'
  if (/^3[47]/.test(digits)) return 'Amex'
  if (/^6/.test(digits)) return 'Elo'
  return 'Cartão'
}

// Algoritmo de Luhn: mesma checagem que uma maquininha faria.
function isValidLuhn(number: string) {
  const digits = onlyDigits(number)
  if (digits.length < 13) return false
  let sum = 0
  let double = false
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = Number(digits[i])
    if (double) {
      digit *= 2
      if (digit > 9) digit -= 9
    }
    sum += digit
    double = !double
  }
  return sum % 10 === 0
}

function isValidExpiry(value: string) {
  const [month, year] = value.split('/')
  if (!month || !year || year.length < 2) return false
  const monthNumber = Number(month)
  if (monthNumber < 1 || monthNumber > 12) return false
  const now = new Date()
  const expiry = new Date(2000 + Number(year), monthNumber, 0, 23, 59, 59)
  return expiry >= now
}

type Props = {
  open: boolean
  onClose: () => void
  title: string
  description: string
  amount: number
  onConfirm: (result: CheckoutResult) => Promise<void>
}

export function CheckoutModal({ open, onClose, title, description, amount, onConfirm }: Props) {
  const [number, setNumber] = useState(TEST_CARD)
  const [holder, setHolder] = useState('')
  const [expiry, setExpiry] = useState('12/30')
  const [cvv, setCvv] = useState('123')
  const [stage, setStage] = useState<'form' | 'processing' | 'done'>('form')
  const [error, setError] = useState('')

  useEffect(() => {
    if (open) {
      setStage('form')
      setError('')
    }
  }, [open])

  const brand = detectBrand(number)
  const last4 = onlyDigits(number).slice(-4)

  function validate() {
    if (!isValidLuhn(number)) return 'Número de cartão inválido.'
    if (holder.trim().length < 3) return 'Informe o nome impresso no cartão.'
    if (!isValidExpiry(expiry)) return 'Validade inválida ou vencida.'
    if (onlyDigits(cvv).length < 3) return 'CVV inválido.'
    return ''
  }

  async function submit() {
    const problem = validate()
    if (problem) { setError(problem); return }

    setError('')
    setStage('processing')

    // Latência artificial: dá ao usuário a sensação de autorização real.
    await new Promise(resolve => setTimeout(resolve, 1600))

    try {
      await onConfirm({ last4, brand })
      setStage('done')
    } catch (exception) {
      setStage('form')
      setError(exception instanceof Error ? exception.message : 'Pagamento não autorizado.')
    }
  }

  function finish() {
    onClose()
  }

  return (
    <Modal open={open} onClose={stage === 'processing' ? () => {} : onClose} className="max-w-md">
      {stage === 'done' ? (
        <div className="text-center">
          <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-sage-100 text-sage-700">
            <CheckCircle2 size={32} />
          </span>
          <h2 className="mt-5 text-2xl font-semibold text-sage-700">Pagamento aprovado</h2>
          <p className="mt-2 text-sm text-sage-500">{title}</p>
          <div className="mt-6 space-y-2 rounded-2xl bg-sage-50 p-5 text-left text-sm">
            <div className="flex justify-between"><span className="text-sage-500">Valor</span><strong>R$ {amount.toFixed(2).replace('.', ',')}</strong></div>
            <div className="flex justify-between"><span className="text-sage-500">Cartão</span><span>{brand} •••• {last4}</span></div>
            <div className="flex justify-between"><span className="text-sage-500">Data</span><span>{new Date().toLocaleDateString('pt-BR')}</span></div>
          </div>
          <p className="mt-4 text-xs text-sage-500">Transação simulada — nenhum valor foi cobrado.</p>
          <Button full className="mt-6" onClick={finish}>Concluir</Button>
        </div>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-sage-100 text-sage-700"><CreditCard size={20} /></span>
            <div>
              <h2 className="text-xl font-semibold text-sage-700">{title}</h2>
              <p className="mt-1 text-sm text-sage-500">{description}</p>
            </div>
          </div>

          <div className="mt-5 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
            <ShieldAlert size={26} className="shrink-0" />
            <p>
              Ambiente de <strong>simulação</strong>. Nenhuma cobrança é feita e nenhum cartão real deve ser
              usado. O cartão de teste já vem preenchido.
            </p>
          </div>

          <div className="mt-5 flex items-baseline justify-between rounded-2xl bg-sage-50 p-4">
            <span className="text-sm text-sage-600">Total</span>
            <strong className="text-2xl text-sage-700">R$ {amount.toFixed(2).replace('.', ',')}</strong>
          </div>

          <div className="mt-5 space-y-4">
            <label className="block">
              <span className="text-sm font-medium text-sage-700">Número do cartão</span>
              <div className="relative mt-1">
                <input
                  value={number}
                  onChange={e => setNumber(formatCardNumber(e.target.value))}
                  inputMode="numeric"
                  disabled={stage === 'processing'}
                  className="w-full rounded-xl border border-sage-200 p-3 pr-16 font-mono tracking-wider"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-sage-500">{brand}</span>
              </div>
            </label>

            <label className="block">
              <span className="text-sm font-medium text-sage-700">Nome impresso no cartão</span>
              <input
                value={holder}
                onChange={e => setHolder(e.target.value.toUpperCase())}
                placeholder="COMO ESTÁ NO CARTÃO"
                disabled={stage === 'processing'}
                className="mt-1 w-full rounded-xl border border-sage-200 p-3 uppercase"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-sm font-medium text-sage-700">Validade</span>
                <input
                  value={expiry}
                  onChange={e => setExpiry(formatExpiry(e.target.value))}
                  placeholder="MM/AA"
                  inputMode="numeric"
                  disabled={stage === 'processing'}
                  className="mt-1 w-full rounded-xl border border-sage-200 p-3 font-mono"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium text-sage-700">CVV</span>
                <input
                  value={cvv}
                  onChange={e => setCvv(onlyDigits(e.target.value).slice(0, 4))}
                  placeholder="000"
                  inputMode="numeric"
                  disabled={stage === 'processing'}
                  className="mt-1 w-full rounded-xl border border-sage-200 p-3 font-mono"
                />
              </label>
            </div>
          </div>

          {error && <p className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}

          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button variant="outline" disabled={stage === 'processing'} onClick={onClose}>Cancelar</Button>
            <Button disabled={stage === 'processing'} onClick={submit}>
              {stage === 'processing' && <LoaderCircle className="animate-spin" size={17} />}
              {stage === 'processing' ? 'Autorizando…' : 'Pagar'}
            </Button>
          </div>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-xs text-sage-500">
            <Lock size={13} /> Seus dados não são armazenados
          </p>
        </>
      )}
    </Modal>
  )
}
