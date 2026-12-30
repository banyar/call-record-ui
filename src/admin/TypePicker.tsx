import type { ReactNode } from 'react'
import type { ValueType } from '../api/types'

/** How each answer type is named, drawn and used, for the question editor's picker. */
export const TYPE_INFO: Record<ValueType, { title: string; hint: string; example: string; preview: ReactNode }> = {
  SINGLE_SELECT: { title: 'Choose one', hint: 'တစ်ခုပဲ ရွေး', example: 'Tag, ONU light', preview: <Chips items={['A', 'B', 'C']} picked={[1]} round /> },
  MULTI_SELECT: { title: 'Choose many', hint: 'အများကြီး ရွေးလို့ရ', example: 'Symptoms', preview: <Chips items={['A', 'B', 'C']} picked={[0, 1]} /> },
  YES_NO: { title: 'Yes / No', hint: 'ဟုတ် / မဟုတ်', example: 'Router restarted?', preview: <Chips items={['Yes', 'No']} picked={[0]} round /> },
  TEXT: { title: 'Short text', hint: 'စာတစ်ကြောင်း', example: 'Account number', preview: <Box lines={1} /> },
  LONG_TEXT: { title: 'Long text', hint: 'စာပိုဒ်', example: 'Customer note', preview: <Box lines={2} /> },
  NUMBER: { title: 'Number', hint: 'ဂဏန်း၊ min/max ထားလို့ရ', example: 'Signal (dBm)', preview: <Box text="-21.5" /> },
  DATETIME: { title: 'Date & time', hint: 'ရက်စွဲ + အချိန် (Yangon)', example: 'Visit time', preview: <Box text="2026-12-30 10:15" /> },
}

/** The types in two groups: picked from a list, or typed in. */
export const TYPE_GROUPS: { name: string; types: ValueType[] }[] = [
  { name: 'Pick from a list', types: ['SINGLE_SELECT', 'MULTI_SELECT', 'YES_NO'] },
  { name: 'Type an answer', types: ['TEXT', 'LONG_TEXT', 'NUMBER', 'DATETIME'] },
]

function Chips({ items, picked, round }: { items: string[]; picked: number[]; round?: boolean }) {
  return (
    <span className="flex flex-wrap gap-1">
      {items.map((t, i) => (
        <span key={t} className={`inline-flex items-center gap-1 rounded border px-1.5 text-[10px] leading-4 ${picked.includes(i) ? 'border-[#1b4965] bg-blue-50 text-slate-900' : 'border-slate-300 text-slate-500'}`}>
          <span className={`inline-block h-2 w-2 border ${round ? 'rounded-full' : 'rounded-[2px]'} ${picked.includes(i) ? 'border-[#1b4965] bg-[#1b4965]' : 'border-slate-400'}`} />{t}
        </span>
      ))}
    </span>
  )
}

function Box({ lines = 1, text }: { lines?: number; text?: string }) {
  return (
    <span className={`block w-full rounded border border-slate-300 bg-white px-1.5 font-mono text-[10px] leading-4 text-slate-500 ${lines > 1 ? 'h-8' : ''}`}>
      {text ?? '\u00a0'}
    </span>
  )
}

/** Answer type as cards with a small picture of what the agent sees. */
export function TypePicker({ value, disabled, onChange }: { value: ValueType; disabled?: boolean; onChange: (t: ValueType) => void }) {
  return (
    <div className="space-y-2">
      {TYPE_GROUPS.map((g) => (
        <div key={g.name} role="radiogroup" aria-label={g.name}>
          <p className="mb-1 text-[11px] font-medium text-slate-500">{g.name}</p>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
            {g.types.map((t) => {
              const info = TYPE_INFO[t]
              const picked = value === t
              return (
                <label key={t} title={t}
                  className={`flex min-w-0 flex-col gap-1 rounded-md border bg-white px-2 py-1.5 ${disabled ? (picked ? '' : 'opacity-40') : 'cursor-pointer hover:border-slate-400 hover:bg-slate-50'} border-slate-300 has-checked:border-[#1b4965] has-checked:bg-blue-50 has-checked:ring-1 has-checked:ring-[#1b4965] has-focus-visible:ring-2 has-focus-visible:ring-blue-500`}>
                  <span className="flex items-center gap-1.5">
                    <input type="radio" name="qe_type" id={`qe_type_${t}`} value={t} className="shrink-0 accent-[#1b4965]"
                      checked={picked} disabled={disabled} onChange={() => onChange(t)} />
                    <span className="truncate text-xs font-semibold text-slate-900">{info.title}</span>
                    {disabled && picked && <span className="ml-auto text-[10px] text-slate-500" aria-label="fixed after publish">🔒</span>}
                  </span>
                  <span aria-hidden className="pointer-events-none">{info.preview}</span>
                  <span className="truncate text-[10px] leading-4 text-slate-500">{info.hint} · e.g. {info.example}</span>
                </label>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}
