import type { AnswerValue, Question } from '../api/types'
import { fromYangonInput, toYangonInput } from './form'

interface Props {
  question: Question
  value: AnswerValue | undefined
  error?: string
  /** Retired option codes the saved answer already has (still shown). */
  keep?: string[]
  disabled?: boolean
  onChange: (v: AnswerValue) => void
}

const input =
  'min-h-[36px] w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-slate-100'

/** An option as a small card, like the category cards: the native radio/checkbox stays for keyboard and screen readers. */
const pill =
  'inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700 hover:border-slate-400 hover:bg-slate-50 has-checked:border-[#1b4965] has-checked:bg-blue-50 has-checked:font-semibold has-checked:text-slate-900 has-checked:ring-1 has-checked:ring-[#1b4965] has-focus-visible:ring-2 has-focus-visible:ring-blue-500 has-disabled:cursor-default has-disabled:opacity-60'
const mark = 'shrink-0 accent-[#1b4965]'

/** Above this many options a single select stays a dropdown, so a long list does not fill the form. */
export const MAX_OPTION_CARDS = 10

/** One question of a form, for any of the seven value types. */
export function QuestionField({ question: q, value, error, keep = [], disabled, onChange }: Props) {
  const id = `q_${q.code}`
  const options = q.options.filter((o) => o.status === 'ACTIVE' || keep.includes(o.code))
  const describedBy = [(q.help_text || (q.value_type === 'NUMBER' && q.validation?.min !== undefined && q.validation?.max !== undefined)) && `${id}_help`, error && `${id}_err`].filter(Boolean).join(' ') || undefined
  const common = { id, disabled, 'aria-invalid': !!error || undefined, 'aria-describedby': describedBy }
  let field
  switch (q.value_type) {
    case 'LONG_TEXT':
      field = <textarea {...common} rows={3} placeholder="Enter detailed customer responses here..." className={input} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
      break
    case 'NUMBER':
      field = (
        <input {...common} type="number" inputMode="decimal" step="any" className={input} min={q.validation?.min} max={q.validation?.max}
          value={value === null || value === undefined ? '' : String(value)} onChange={(e) => onChange(e.target.value)} />
      )
      break
    case 'DATETIME':
      field = (
        <input {...common} type="datetime-local" className={input} value={toYangonInput(value as string)}
          onChange={(e) => onChange(fromYangonInput(e.target.value) || null)} />
      )
      break
    case 'YES_NO':
      field = (
        <div role="radiogroup" aria-labelledby={`${id}_label`} aria-describedby={describedBy} className="flex flex-wrap gap-1.5">
          {[true, false].map((b) => (
            <label key={String(b)} className={`${pill} min-w-[72px]`}>
              <input type="radio" name={id} className={mark} disabled={disabled} checked={value === b} onChange={() => onChange(b)} />
              {b ? 'Yes' : 'No'}
            </label>
          ))}
        </div>
      )
      break
    case 'SINGLE_SELECT':
      field = options.length <= MAX_OPTION_CARDS ? (
        <div role="radiogroup" aria-labelledby={`${id}_label`} aria-describedby={describedBy} className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <label key={o.code} className={pill}>
              <input type="radio" name={id} value={o.code} className={mark} disabled={disabled} checked={value === o.code}
                onChange={() => onChange(o.code)}
                // An optional answer can be cleared by clicking the picked option again.
                onClick={() => { if (value === o.code && !q.required) onChange(null) }} />
              {o.label}
              {o.status === 'RETIRED' && <span className="font-normal text-slate-500">(retired)</span>}
            </label>
          ))}
        </div>
      ) : (
        <select {...common} className={`cr-select w-full ${value ? '' : 'is-empty'}`} title={options.find((o) => o.code === value)?.label} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value || null)}>
          <option value="">Select…</option>
          {options.map((o) => (
            <option key={o.code} value={o.code}>
              {o.label}
              {o.status === 'RETIRED' ? ' (retired)' : ''}
            </option>
          ))}
        </select>
      )
      break
    case 'MULTI_SELECT': {
      const picked = Array.isArray(value) ? value : []
      field = (
        <div role="group" aria-labelledby={`${id}_label`} aria-describedby={describedBy} className="flex flex-wrap gap-1.5">
          {options.map((o) => (
            <label key={o.code} className={pill}>
              <input type="checkbox" className={mark} disabled={disabled} checked={picked.includes(o.code)}
                onChange={(e) => onChange(e.target.checked ? [...picked, o.code] : picked.filter((c) => c !== o.code))} />
              {o.label}
            </label>
          ))}
        </div>
      )
      break
    }
    default:
      field = <input {...common} type="text" className={input} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} />
  }
  // Option cards wrap better across the full width.
  const wide = q.value_type === 'LONG_TEXT' || q.value_type === 'MULTI_SELECT' || (q.value_type === 'SINGLE_SELECT' && options.length <= MAX_OPTION_CARDS)
  const r = q.validation ?? {}
  const hint = q.value_type === 'NUMBER' && r.min !== undefined && r.max !== undefined ? `Between ${r.min} and ${r.max}.` : ''
  return (
    <div className={`${wide ? 'sm:col-span-2' : ''} ${error ? 'rounded-md bg-red-50/60 p-1.5 outline-2 outline-offset-1 outline-red-600' : ''}`} data-field={q.code}>
      <label id={`${id}_label`} htmlFor={q.value_type === 'YES_NO' || q.value_type === 'MULTI_SELECT' || (q.value_type === 'SINGLE_SELECT' && options.length <= MAX_OPTION_CARDS) ? undefined : id}
        className="mb-1 block text-xs font-medium text-slate-700">
        {q.label}
        {q.required && <span className="text-red-600" aria-label="required"> *</span>}
      </label>
      {field}
      {(q.help_text || hint) && <p id={`${id}_help`} className="mt-0.5 text-[11px] text-slate-500">{q.help_text || hint}</p>}
      {error && <p id={`${id}_err`} className="mt-0.5 text-[11px] text-red-600">{error}</p>}
    </div>
  )
}
