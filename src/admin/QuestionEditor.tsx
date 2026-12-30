import { useState } from 'react'
import { ApiError } from '../api/client'
import type { Question, QuestionInput, QuestionOption } from '../api/types'
import { isSelect } from '../api/types'
import { fillOptionCodes, questionCode } from '../shared/codes'
import { Alert, Button } from '../shared/ui'
import { TYPE_INFO, TypePicker } from './TypePicker'

const inp = 'w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100 disabled:text-slate-500'

interface Props {
  question?: Question
  /** Codes this set has published: such a question keeps its code, type and options. */
  publishedCodes: string[]
  /** Codes other questions of the set use (the draft's and published ones): a new code avoids them. */
  takenCodes: string[]
  /** The version's questions, in order: the ones a condition can depend on. */
  questions: Question[]
  onSave: (q: QuestionInput) => Promise<void>
  onCancel: () => void
}

const num = (s: string) => (s.trim() === '' ? undefined : Number(s))
// Option inputs share a row, so they must not take the full width.
const optInp = inp.replace('w-full ', '')
const blankOption = (): QuestionOption => ({ code: '', label: '', status: 'ACTIVE' })
const MSG_QUESTION = 'Check the highlighted fields to save this question.'

/** Adds or changes one question of a draft. */
export function QuestionEditor({ question, publishedCodes, takenCodes, questions, onSave, onCancel }: Props) {
  const published = !!question && publishedCodes.includes(question.code)
  const publishedOptions = published ? question.options.map((o) => o.code) : []
  const [q, setQ] = useState<QuestionInput>(() => ({
    code: question?.code ?? '', label: question?.label ?? '', help_text: question?.help_text ?? '',
    value_type: question?.value_type ?? 'SINGLE_SELECT',
    // A new select question starts with one empty option row to fill in.
    options: question ? question.options : [blankOption()],
    required: question?.required ?? true, show_in_list: question?.show_in_list ?? false,
    validation: question?.validation ?? {}, show_when: question?.show_when ?? null, status: question?.status ?? 'ACTIVE',
  }))
  // A condition depends on an earlier active single-select or yes / no
  // question that is always shown (one level).
  const pos = question ? questions.findIndex((x) => x.id === question.id) : questions.length
  const controllers = questions.slice(0, pos < 0 ? questions.length : pos)
    .filter((x) => x.status === 'ACTIVE' && !x.show_when && (x.value_type === 'SINGLE_SELECT' || x.value_type === 'YES_NO'))
  const ctl = questions.find((x) => x.code === q.show_when?.question)
  const ctlValues = !ctl ? [] : ctl.value_type === 'YES_NO'
    ? [{ code: 'yes', label: 'Yes' }, { code: 'no', label: 'No' }]
    : ctl.options.filter((o) => o.status === 'ACTIVE' || q.show_when?.in.includes(o.code))
  const dependents = question ? questions.filter((x) => x.show_when?.question === question.code) : []
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState('')
  const [saving, setSaving] = useState(false)
  // Set when a type change dropped rules that were filled in.
  const [clearedRules, setClearedRules] = useState('')
  // Codes are never typed: an existing question keeps its code, a new one gets
  // one made from its label (a Myanmar label gets q_1, q_2, …), and options
  // likewise (fillOptionCodes at save).
  const autoCode = question ? question.code : questionCode(q.label, takenCodes)
  const set = <K extends keyof QuestionInput>(k: K, v: QuestionInput[K]) => setQ((p) => ({ ...p, [k]: v }))
  const setOpt = (i: number, o: Partial<QuestionOption>) => set('options', q.options.map((x, j) => (j === i ? { ...x, ...o } : x)))
  const rule = (k: keyof QuestionInput['validation'], v: string) => set('validation', { ...q.validation, [k]: num(v) })
  const err = (k: string) => errors[k] && <p className="mt-1 text-xs font-medium text-red-700">{errors[k]}</p>

  const save = async () => {
    // Rows left completely empty are dropped, not sent.
    const options = isSelect(q.value_type) ? fillOptionCodes(q.options.filter((o) => o.code.trim() !== '' || o.label.trim() !== '')) : []
    const local: Record<string, string> = {}
    if (q.label.trim() === '') local.label = 'Enter the question text.'
    if (isSelect(q.value_type) && !options.some((o) => o.status === 'ACTIVE')) local.options = 'Add at least one active option.'
    else if (options.some((o) => o.label.trim() === '')) local.options = 'Every option needs a label.'
    const v = q.validation
    if (q.value_type === 'NUMBER' && v.min != null && v.max != null && v.min > v.max) local.validation = 'Min value must not be greater than max value.'
    if (q.show_when && q.show_when.in.length === 0) local.show_when = 'Choose at least one answer that shows this question.'
    if ((q.value_type === 'TEXT' || q.value_type === 'LONG_TEXT') && v.min_length != null && v.max_length != null && v.min_length > v.max_length)
      local.validation = 'Min length must not be greater than max length.'
    if (Object.keys(local).length) {
      setErrors(local)
      setBanner(MSG_QUESTION)
      if (isSelect(q.value_type) && q.options.length === 0) set('options', [blankOption()])
      return
    }
    setSaving(true)
    setBanner('')
    setErrors({})
    const body: QuestionInput = {
      ...q, code: autoCode, label: q.label.trim(),
      options: options.map((o) => ({ ...o, label: o.label.trim() })),
    }
    try {
      await onSave(body)
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.fields)
        // The code has no field on screen any more: show its message in the banner.
        setBanner(e.fields.code ? `${e.message} ${e.fields.code}` : e.message)
      } else setBanner(String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="space-y-3" noValidate onSubmit={(e) => { e.preventDefault(); void save() }}>
      {banner && <Alert><p>{banner}</p></Alert>}
      {published && (
        <Alert tone="blue"><p>This question was published in an earlier version: its code, type and published options stay. Retire options or the question instead of removing them.</p></Alert>
      )}
      <div className="space-y-3">
        <div>
          <label htmlFor="qe_label" className="mb-1 block text-xs font-semibold text-slate-700">Question label <span className="text-red-600">*</span></label>
          <input id="qe_label" className={inp} value={q.label} placeholder="Call Outcome / ONU မီး ဘာအရောင်လဲ" onChange={(e) => set('label', e.target.value)} />
          {err('label')}
        </div>
        <div>
          <label htmlFor="qe_help" className="mb-1 block text-xs font-semibold text-slate-700">Help text</label>
          <input id="qe_help" className={inp} value={q.help_text} placeholder="Hint shown under the question (optional)" onChange={(e) => set('help_text', e.target.value)} />
        </div>
        <fieldset>
          <legend className="mb-1 block text-xs font-semibold text-slate-700">Answer type <span className="text-red-600">*</span></legend>
          <TypePicker value={q.value_type} disabled={published}
            onChange={(t) => {
              const had = Object.values(q.validation ?? {}).some((v) => v !== undefined && v !== null && v !== '')
              setClearedRules(had ? `The ${TYPE_INFO[q.value_type].title.toLowerCase()} rules were cleared because the answer type changed.` : '')
              setQ((p) => ({ ...p, value_type: t, validation: {}, options: isSelect(t) && p.options.length === 0 ? [blankOption()] : p.options }))
            }} />
          <p className="mt-1 text-[11px] text-slate-500">
            {published ? 'ပုံသေ type ၇ မျိုးပဲ ရှိပါတယ် (PRD)။ Publish ပြီးသား မေးခွန်းရဲ့ type ကို ပြောင်းလို့ မရပါ။' : 'ပုံသေ type ၇ မျိုးပဲ ရှိပါတယ် (PRD)။ ပုံက agent မြင်ရမယ့် ပုံစံပါ။'}
          </p>
          {clearedRules && <p role="status" className="mt-1 text-[11px] text-amber-800">{clearedRules}</p>}
          {dependents.length > 0 && q.value_type !== 'SINGLE_SELECT' && q.value_type !== 'YES_NO' && (
            <p className="mt-1 text-[11px] text-amber-800">Other questions show only when this one has a value: keep it Choose one or Yes / No.</p>
          )}
          {err('value_type')}
        </fieldset>
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <label className="flex items-center gap-2"><input type="checkbox" checked={q.required} onChange={(e) => set('required', e.target.checked)} /> Required</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={q.show_in_list} onChange={(e) => set('show_in_list', e.target.checked)} /> Show in call list</label>
        </div>
      </div>

      {isSelect(q.value_type) && (
        <fieldset className={`rounded-md border p-3 ${errors.options ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-slate-50'}`}>
          <legend className="px-1 text-xs font-semibold text-slate-700">Options <span className="text-red-600">*</span></legend>
          <p className="mb-2 text-[11px] text-slate-500">The choices the agent sees. At least one active option.</p>
          <ul className="space-y-2">
            {q.options.map((o, i) => {
              const locked = publishedOptions.includes(o.code)
              return (
                <li key={i} className="flex items-center gap-2">
                  <input aria-label={`Option ${i + 1} label`} placeholder={i === 0 ? 'Resolved over phone / ဖုန်းနဲ့ ဖြေရှင်းပြီး' : `Option ${i + 1}`} className={`${optInp} min-w-0 flex-1`} value={o.label}
                    onChange={(e) => setOpt(i, { label: e.target.value })} />
                  {locked ? (
                    <Button variant="ghost" onClick={() => setOpt(i, { status: o.status === 'ACTIVE' ? 'RETIRED' : 'ACTIVE' })}>
                      {o.status === 'ACTIVE' ? 'Retire' : 'Restore'}
                    </Button>
                  ) : (
                    <Button variant="ghost" aria-label={`Remove option ${i + 1}`} onClick={() => set('options', q.options.filter((_, j) => j !== i))}>Remove</Button>
                  )}
                  {o.status === 'RETIRED' && <span className="text-xs text-slate-500">retired</span>}
                </li>
              )
            })}
          </ul>
          <Button className="mt-2" onClick={() => set('options', [...q.options, blankOption()])}>+ Add option</Button>
          {err('options')}
        </fieldset>
      )}

      {(q.value_type === 'TEXT' || q.value_type === 'LONG_TEXT') && (
        <div className={`grid gap-3 ${q.value_type === 'TEXT' ? 'grid-cols-3' : 'grid-cols-2'}`}>
          <Rule id="min_length" label="Min length" value={q.validation.min_length} onChange={(v) => rule('min_length', v)} />
          <Rule id="max_length" label="Max length" value={q.validation.max_length} onChange={(v) => rule('max_length', v)} />
          {/* As in the prototype: a pattern only for one-line text. */}
          {q.value_type === 'TEXT' && (
            <div>
              <label htmlFor="qe_pattern" className="mb-1 block text-xs font-semibold text-slate-700">Pattern (regex)</label>
              <input id="qe_pattern" className={`${inp} font-mono`} value={q.validation.pattern ?? ''}
                onChange={(e) => set('validation', { ...q.validation, pattern: e.target.value || undefined })} />
            </div>
          )}
        </div>
      )}
      {q.value_type === 'NUMBER' && (
        <div className="grid grid-cols-2 gap-3">
          <Rule id="min" label="Min value" value={q.validation.min} onChange={(v) => rule('min', v)} />
          <Rule id="max" label="Max value" value={q.validation.max} onChange={(v) => rule('max', v)} />
        </div>
      )}
      {err('validation')}

      <fieldset className={`rounded-md border p-3 ${errors.show_when ? 'border-red-300 bg-red-50' : 'border-slate-200 bg-slate-50'}`}>
        <legend className="px-1 text-xs font-semibold text-slate-700">Show only when</legend>
        {dependents.length > 0 ? (
          <p className="text-[11px] text-slate-500">
            {dependents.map((x) => x.label).join(', ')} {dependents.length === 1 ? 'depends' : 'depend'} on this question, so it is always shown.
          </p>
        ) : (
          <>
            <p className="mb-2 text-[11px] text-slate-500">
              Ask this question only for some answers of an earlier single select or yes / no question (e.g. only for one tag). A hidden question is not required.
            </p>
            <select aria-label="Depends on question" className="cr-select w-full" value={q.show_when?.question ?? ''}
              onChange={(e) => set('show_when', e.target.value ? { question: e.target.value, in: [] } : null)}>
              <option value="">Always shown</option>
              {controllers.map((x) => <option key={x.code} value={x.code}>{x.label}</option>)}
              {ctl && !controllers.includes(ctl) && <option value={ctl.code}>{ctl.label} (not allowed)</option>}
            </select>
            {q.show_when && (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm" role="group" aria-label="Answers that show this question">
                {ctlValues.map((o) => (
                  <label key={o.code} className="flex items-center gap-2">
                    <input type="checkbox" checked={q.show_when!.in.includes(o.code)}
                      onChange={(e) => set('show_when', { question: q.show_when!.question, in: e.target.checked ? [...q.show_when!.in, o.code] : q.show_when!.in.filter((c) => c !== o.code) })} />
                    {o.label}
                  </label>
                ))}
              </div>
            )}
          </>
        )}
        {err('show_when')}
      </fieldset>

      <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
        <Button onClick={onCancel} disabled={saving}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={saving}>{saving ? 'Saving…' : 'Save to draft'}</Button>
      </div>
    </form>
  )
}

function Rule({ id, label, value, onChange }: { id: string; label: string; value?: number; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={`qe_${id}`} className="mb-1 block text-xs font-semibold text-slate-700">{label}</label>
      <input id={`qe_${id}`} type="number" className={inp} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />
    </div>
  )
}
