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
        <div role="radiogroup" aria-labelledby={`${id}_label`} aria-describedby={describedBy} className="flex gap-5 py-1">
          {[true, false].map((b) => (
            <label key={String(b)} className="inline-flex min-h-[32px] items-center gap-2 text-sm">
              <input type="radio" name={id} disabled={disabled} checked={value === b} onChange={() => onChange(b)} />
              {b ? 'Yes' : 'No'}
            </label>
          ))}
        </div>
      )
      break
    case 'SINGLE_SELECT':
      field = (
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
        <div role="group" aria-labelledby={`${id}_label`} aria-describedby={describedBy} className="flex flex-wrap gap-x-5 gap-y-1 py-1">
          {options.map((o) => (
            <label key={o.code} className="inline-flex min-h-[32px] items-center gap-2 text-sm">
              <input type="checkbox" disabled={disabled} checked={picked.includes(o.code)}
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
  const wide = q.value_type === 'LONG_TEXT' || q.value_type === 'MULTI_SELECT'
  const r = q.validation ?? {}
  const hint = q.value_type === 'NUMBER' && r.min !== undefined && r.max !== undefined ? `Between ${r.min} and ${r.max}.` : ''
  return (
    <div className={`${wide ? 'sm:col-span-2' : ''} ${error ? 'rounded-md bg-red-50/60 p-1.5 outline-2 outline-offset-1 outline-red-600' : ''}`} data-field={q.code}>
      <label id={`${id}_label`} htmlFor={q.value_type === 'YES_NO' || q.value_type === 'MULTI_SELECT' ? undefined : id}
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
