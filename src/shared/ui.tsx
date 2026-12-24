import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'

export function Badge({ tone = 'slate', children }: { tone?: 'slate' | 'blue' | 'green' | 'amber' | 'red'; children: ReactNode }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    green: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    red: 'bg-red-50 text-red-700 border-red-200',
  }
  return <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${tones[tone]}`}>{children}</span>
}

export function Button({ variant = 'default', className = '', ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'default' | 'primary' | 'danger' | 'ghost' }) {
  const v = {
    default: 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50',
    primary: 'border border-[#1b4965] bg-[#1b4965] text-white font-semibold hover:bg-[#14384f]',
    danger: 'border border-red-300 bg-white text-red-700 hover:bg-red-50',
    ghost: 'border border-transparent text-slate-700 hover:bg-slate-100',
  }
  return (
    <button type="button" {...props}
      className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-md px-3 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${v[variant]} ${className}`} />
  )
}

export function Alert({ tone = 'red', children }: { tone?: 'red' | 'amber' | 'blue' | 'green'; children: ReactNode }) {
  const tones = {
    red: 'border-red-200 bg-red-50 text-red-800',
    amber: 'border-amber-200 bg-amber-50 text-amber-900',
    blue: 'border-blue-200 bg-blue-50 text-blue-900',
    green: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  }
  return (
    <div role={tone === 'red' ? 'alert' : 'status'} className={`rounded-md border px-3 py-2 text-sm ${tones[tone]}`}>
      {children}
    </div>
  )
}

/** A modal dialog on the native <dialog> (focus trap and Escape for free). */
export function Modal({ open, title, onClose, children, wide, xl, tone = 'light', subtitle, badge, footer }: {
  open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean
  /** Wider still: the add / edit call form. */
  xl?: boolean
  /** Header colour: light (admin), navy (add/edit a call), dark (view a call). */
  tone?: 'light' | 'navy' | 'dark'
  subtitle?: string
  /** Shown before the title, e.g. the call ref. */
  badge?: string
  /** Pinned under the scrolling body. */
  footer?: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])
  const head = {
    light: { bar: 'border-b border-slate-200 bg-white', title: 'text-slate-900', sub: 'text-slate-500', x: 'text-slate-500 hover:bg-slate-100' },
    navy: { bar: 'bg-[#1b4965]', title: 'text-white', sub: 'text-sky-200', x: 'text-sky-200 hover:text-white' },
    dark: { bar: 'bg-slate-800', title: 'text-white', sub: 'text-slate-300', x: 'text-slate-400 hover:text-white' },
  }[tone]
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="modal-title"
      className={`m-auto w-[calc(100%-2rem)] ${xl ? 'max-w-4xl' : wide ? 'max-w-2xl' : 'max-w-xl'} overflow-hidden rounded-lg border border-slate-200 p-0 shadow-xl backdrop:bg-slate-900/60`}>
      {open && (
        <div className="flex max-h-[90vh] flex-col">
          <div className={`flex items-center justify-between gap-3 px-5 py-3.5 ${head.bar}`}>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {badge && <span className="rounded border border-blue-400/30 bg-blue-500/20 px-2 py-0.5 font-mono text-xs text-blue-200">{badge}</span>}
                <h2 id="modal-title" className={`text-base font-bold ${head.title}`}>{title}</h2>
              </div>
              {subtitle && <p className={`text-xs ${head.sub}`}>{subtitle}</p>}
            </div>
            <button type="button" aria-label="Close" onClick={onClose} className={`min-h-[36px] min-w-[36px] rounded p-1 ${head.x}`}>
              <svg className="mx-auto h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
          <div className="overflow-y-auto p-5">{children}</div>
          {footer && <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}

export interface ToastItem { id: number; text: string; kind: 'success' | 'error' | 'info' }

/** Short messages in the corner that go away by themselves. */
export function useToasts(): [ToastItem[], (text: string, kind?: ToastItem['kind']) => void] {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((text: string, kind: ToastItem['kind'] = 'info') => {
    const id = Date.now() + Math.random()
    setItems((t) => [...t, { id, text, kind }])
    setTimeout(() => setItems((t) => t.filter((x) => x.id !== id)), 4500)
  }, [])
  return [items, push]
}

export function Toasts({ items }: { items: ToastItem[] }) {
  const tone = { success: 'bg-emerald-900 border-emerald-700', error: 'bg-red-900 border-red-700', info: 'bg-slate-800 border-slate-700' }
  return (
    <div className="fixed bottom-4 right-4 z-50 flex max-w-sm flex-col gap-2" aria-live="polite">
      {items.map((t) => <div key={t.id} className={`rounded-lg border px-4 py-2.5 text-xs font-medium text-white shadow-lg ${tone[t.kind]}`}>{t.text}</div>)}
    </div>
  )
}

export function Spinner({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center gap-2 py-6 text-sm text-slate-500">
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-blue-600" aria-hidden />
      {label}
    </div>
  )
}
