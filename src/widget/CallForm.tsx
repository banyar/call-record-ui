import { useMemo, useState } from 'react'
import { ApiError, widgetApi } from '../api/client'
import type { Answers, CallRecord, Direction, QuestionSet, Team, TicketCategory, Viewer } from '../api/types'
import {
  activeSetOf, answerText, checkAnswers, cleanAnswers, fromYangonInput, liveQuestions, MSG_VALIDATION, nowYangonInput, offeredCategories, shownQuestions, teamLabel, toYangonInput,
} from '../shared/form'
import { QuestionField } from '../shared/QuestionField'
import { Alert, Button } from '../shared/ui'

interface Props {
  ticketId: number
  viewer: Viewer
  /** On edit: the version the record was answered under. */
  questionSet?: QuestionSet
  /** The ticket's categories and versions (TicketCallRecords): on add, the agent picks one of the team's categories. */
  categories: TicketCategory[]
  questionSets: Record<string, QuestionSet>
  /** The ACTIVE version now, to say when a newer one was published meanwhile. */
  activeNow?: QuestionSet
  record?: CallRecord
  onSaved: (rec: CallRecord, created: boolean) => void
  onReloadRecord?: () => void
  onCancel: () => void
  /** Admin preview: same form and checks, nothing is sent to the API. */
  preview?: boolean
  /** Category picked when the form opens (preview). */
  initialCategoryId?: number
  /** Called instead of switching when another category is picked (preview opens it in the admin). */
  onPickOther?: (id: number) => void
}

const MSG_PREVIEW_OK = 'All answers pass the checks. Nothing is saved in preview.'

const sel = 'min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'
const lbl = 'mb-1 block text-xs font-semibold text-slate-700'
const box = 'min-h-[36px] rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900'
const bad = 'outline-2 outline-offset-1 outline-red-600'

/** Teams whose new calls are entered in steps; other teams keep the one-page form. */
export const STEP_TEAMS: readonly Team[] = ['CS']

/** Steps of a new call: the call's details, its answers, then a last look before saving. */
const STEPS = ['Call details', 'Questions', 'Review'] as const
type Step = 1 | 2 | 3
const DIRECTIONS: { value: Direction; label: string; icon: string; hint: string }[] = [
  { value: 'INBOUND', label: 'Inbound', icon: '↙', hint: 'The customer called.' },
  { value: 'OUTBOUND', label: 'Outbound', icon: '↗', hint: 'The agent called the customer.' },
]
const ENVELOPE = ['direction', 'team', 'category_id', 'call_started_at', 'external_call_id']

/** The step that shows a field with an error: the envelope's on 1, the answers' on 2. */
export function stepOfErrors(errors: Record<string, string>): Step | null {
  const keys = Object.keys(errors)
  if (!keys.length) return null
  return keys.some((k) => ENVELOPE.includes(k)) ? 1 : 2
}

/** Add or edit a call: the fixed envelope, then the questions of one version. */
export function CallForm({ ticketId, viewer, questionSet, categories, questionSets, activeNow, record, onSaved, onReloadRecord, onCancel, preview, initialCategoryId, onPickOther }: Props) {
  const editing = !!record
  const [team, setTeam] = useState<Team>(record?.team ?? viewer.teams.find((t) => offeredCategories(categories, questionSets, t).length) ?? viewer.teams[0])
  const [direction, setDirection] = useState<Direction>(record?.direction ?? 'OUTBOUND')
  // One category per call, fixed after save. On add the agent picks it; its
  // ACTIVE version is pinned when picked (PRD Flow 1).
  const [categoryId, setCategoryId] = useState<number>(record?.category_id ?? initialCategoryId ?? 0)
  const [set, setSet] = useState<QuestionSet | undefined>(questionSet ?? (initialCategoryId ? activeSetOf(categories, questionSets, initialCategoryId) : undefined))
  const [callTime, setCallTime] = useState(record ? toYangonInput(record.call_started_at) : nowYangonInput())
  const [extId, setExtId] = useState(record?.external_call_id ?? '')
  const [answers, setAnswers] = useState<Answers>(record?.answers ?? {})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState<{ code: string; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [step, setStep] = useState<Step>(1)
  const wizard = !editing && STEP_TEAMS.includes(team)
  const offered = useMemo(() => offeredCategories(categories, questionSets, team), [categories, questionSets, team])
  const questions = useMemo(() => liveQuestions(set), [set])

  const pickCategory = (id: number) => {
    if (editing) return
    if (onPickOther && id && id !== categoryId) {
      onPickOther(id)
      return
    }
    setCategoryId(id)
    const next = id ? activeSetOf(categories, questionSets, id) : undefined
    if (next?.id !== set?.id) {
      setSet(next)
      setAnswers({})
    }
    // Answer errors belonged to the old questions; keep the envelope's.
    setErrors(({ call_started_at, external_call_id }) =>
      Object.fromEntries(Object.entries({ call_started_at, external_call_id }).filter(([, v]) => v)) as Record<string, string>)
  }
  const changeTeam = (t: Team) => {
    setTeam(t)
    setStep(1)
    pickCategory(0)
  }

  const envelopeErrors = () => {
    const e: Record<string, string> = {}
    if (!callTime) e.call_started_at = 'Enter the call time.'
    if (!categoryId || !set) e.category_id = 'Choose a category.'
    return e
  }
  const goTo = (s: Step) => {
    setStep(s)
    setBanner(null)
  }
  /** Leaves step 1 or 2 only when its own fields are complete. */
  const next = () => {
    const fieldErrors = step === 1 ? envelopeErrors() : checkAnswers(questions, answers, record?.answers)
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length) {
      setBanner({ code: 'validation', message: step === 1 ? 'Complete the highlighted fields to continue.' : MSG_VALIDATION.replace('save this call', 'continue') })
      return
    }
    goTo((step + 1) as Step)
  }

  const save = async () => {
    const fieldErrors = { ...checkAnswers(questions, answers, record?.answers), ...envelopeErrors() }
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length || !set) {
      setBanner({ code: 'validation', message: MSG_VALIDATION })
      if (wizard) setStep(stepOfErrors(fieldErrors) ?? 1)
      return
    }
    if (preview) {
      setBanner({ code: 'preview_ok', message: MSG_PREVIEW_OK })
      return
    }
    setSaving(true)
    setBanner(null)
    const input = {
      direction, team, category_id: categoryId,
      agent_rt_user: record?.agent_rt_user ?? viewer.user,
      agent_display_name: record?.agent_display_name ?? viewer.name,
      call_started_at: fromYangonInput(callTime),
      external_call_id: extId.trim(),
      question_set_id: set.id,
      row_version: record?.row_version,
      answers: cleanAnswers(questions, answers),
    }
    try {
      const saved = editing ? await widgetApi.update(record.id, input) : await widgetApi.create(ticketId, input)
      onSaved(saved, !editing)
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError({ status: 0, code: 'unavailable', message: String(e) })
      setErrors(err.fields)
      setBanner({ code: err.code, message: err.message })
      // Show the field the API refused; other errors stay on the review.
      if (wizard) setStep((s) => stepOfErrors(err.fields ?? {}) ?? s)
    } finally {
      setSaving(false)
    }
  }

  const stale = !editing && set && activeNow && activeNow.id !== set.id && activeNow.category_id === set.category_id
  const categoryName = record?.category_name ?? offered.find((c) => c.id === categoryId)?.name ?? ''
  const noCategory = !editing && offered.length === 0
  const showDetails = !wizard || step === 1
  const showQuestions = !wizard || step === 2
  const review = wizard && step === 3
  const answered = shownQuestions(questions, answers).filter((q) => answerText(q, answers[q.code]))
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (wizard && step < 3) next(); else void save() }} noValidate>
      {wizard && (
        <ol className="flex items-center gap-2 text-xs" aria-label="Steps">
          {STEPS.map((name, i) => {
            const n = (i + 1) as Step
            const state = n === step ? 'current' : n < step ? 'done' : 'todo'
            return (
              <li key={name} className="flex min-w-0 flex-1 items-center gap-2">
                <button type="button" disabled={n >= step || saving} onClick={() => goTo(n)} aria-current={n === step ? 'step' : undefined}
                  className={`flex min-h-[36px] min-w-0 items-center gap-2 rounded-md px-1 text-left ${n < step ? 'cursor-pointer hover:bg-slate-100' : 'cursor-default'}`}>
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                    state === 'current' ? 'bg-[#1b4965] text-white' : state === 'done' ? 'bg-emerald-600 text-white' : 'border border-slate-300 text-slate-500'}`}>
                    {state === 'done' ? '✓' : n}
                  </span>
                  <span className={`truncate ${state === 'current' ? 'font-semibold text-slate-900' : 'text-slate-600'}`}>{name}</span>
                </button>
                {n < 3 && <span className={`h-px flex-1 ${n < step ? 'bg-emerald-600' : 'bg-slate-300'}`} aria-hidden />}
              </li>
            )
          })}
        </ol>
      )}

      {showDetails && <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
        <fieldset>
          <legend className={lbl}>Call direction <span className="text-red-600">*</span></legend>
          <div className="grid grid-cols-2 rounded-md border border-slate-300 bg-white p-0.5">
            {DIRECTIONS.map((d) => (
              <label key={d.value} title={d.hint}
                className="flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded px-2 text-xs font-medium text-slate-600 hover:bg-slate-50 has-checked:bg-[#1b4965] has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-blue-500">
                <input type="radio" name="f_direction" id={`f_direction_${d.value}`} value={d.value} className="sr-only"
                  checked={direction === d.value} onChange={() => setDirection(d.value)} />
                <span aria-hidden>{d.icon}</span>{d.label}
              </label>
            ))}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500">{DIRECTIONS.find((d) => d.value === direction)?.hint}</p>
        </fieldset>
        <div>
          {!editing && viewer.teams.length > 1 ? (
            <>
              <label htmlFor="f_team" className={lbl}>Team</label>
              <select id="f_team" className="cr-select w-full" value={team}
                onChange={(e) => changeTeam(e.target.value as Team)}>
                {viewer.teams.map((t) => <option key={t} value={t}>{teamLabel(t)}</option>)}
              </select>
            </>
          ) : (
            <>
              <span className={lbl}>Team</span>
              <div className={box}>{teamLabel(team)} <span className="text-xs text-slate-500">({editing ? 'fixed after save' : 'from your RT group'})</span></div>
            </>
          )}
        </div>
        {editing && (
          <div>
            <span className={lbl}>Category</span>
            <div className={box}>{categoryName} <span className="text-xs text-slate-500">(fixed after save)</span></div>
          </div>
        )}
        <div>
          <span className={lbl}>Agent</span>
          <div className={box}>{record?.agent_display_name ?? viewer.name}</div>
        </div>
        {!editing && (
          <fieldset className="sm:col-span-3" aria-describedby={errors.category_id ? 'f_category_err' : undefined}>
            <legend className={lbl}>Category <span className="text-red-600">*</span></legend>
            {noCategory ? (
              <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{teamLabel(team)} has no category with a published question set yet. Ask a question admin to publish one.</p>
            ) : (
              <div className={`grid grid-cols-1 gap-1.5 rounded-md sm:grid-cols-2 md:grid-cols-3 ${errors.category_id ? bad : ''}`}>
                {offered.map((c) => (
                  <label key={c.id}
                    className="relative flex cursor-pointer items-start gap-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 hover:border-slate-400 hover:bg-slate-50 has-checked:border-[#1b4965] has-checked:bg-blue-50 has-checked:ring-1 has-checked:ring-[#1b4965] has-focus-visible:ring-2 has-focus-visible:ring-blue-500">
                    <input type="radio" name="f_category" id={`f_category_${c.id}`} value={c.id} className="mt-[3px] shrink-0 accent-[#1b4965]"
                      checked={categoryId === c.id} onChange={() => pickCategory(c.id)} />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold leading-snug text-slate-900">{c.name}</span>
                      {c.description && <span className="line-clamp-1 block text-[11px] leading-snug text-slate-500" title={c.description}>{c.description}</span>}
                    </span>
                  </label>
                ))}
              </div>
            )}
            {errors.category_id && <p id="f_category_err" className="mt-0.5 text-[11px] text-red-600">{errors.category_id}</p>}
          </fieldset>
        )}
        <div>
          <label htmlFor="f_time" className={lbl}>Call time (Yangon) <span className="text-red-600">*</span></label>
          <input id="f_time" type="datetime-local" className={`${sel} font-mono ${errors.call_started_at ? bad : ''}`} value={callTime}
            aria-invalid={!!errors.call_started_at || undefined} onChange={(e) => setCallTime(e.target.value)} />
          {errors.call_started_at && <p className="mt-0.5 text-[11px] text-red-600">{errors.call_started_at}</p>}
        </div>
        <div>
          <label htmlFor="f_ext" className={lbl}>External call ID <span className="font-normal text-slate-500">(optional, from the phone system)</span></label>
          <input id="f_ext" type="text" maxLength={64} placeholder="e.g. PBX-77120" className={`${sel} font-mono ${errors.external_call_id ? bad : ''}`}
            value={extId} onChange={(e) => setExtId(e.target.value)} />
          {errors.external_call_id && <p className="mt-0.5 text-[11px] text-red-600">{errors.external_call_id}</p>}
        </div>
      </div>}

      {showQuestions && <section aria-labelledby="qa_title" className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
          <h3 id="qa_title" className="text-xs font-bold uppercase tracking-wider text-slate-700">{teamLabel(team)}{categoryName && ` · ${categoryName}`} questions</h3>
          {set && (
            <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
              Question set v{set.version_no}{editing ? ' (the version this call was saved under)' : ''}
            </span>
          )}
        </div>
        {stale && set && activeNow && (
          <p className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] text-slate-600">
            A newer version (v{activeNow.version_no}) was published after you opened this form. This call is checked and saved under v{set.version_no}, as opened.
          </p>
        )}
        {noCategory ? (
          <Alert tone="amber">
            <p>{teamLabel(team)} has no category with a published question set yet. Ask a question admin to publish one.</p>
          </Alert>
        ) : !set ? (
          <p className="text-sm text-slate-500">Choose a category to see its questions.</p>
        ) : questions.length === 0 ? (
          <p className="text-sm text-slate-500">This question set has no questions.</p>
        ) : (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {shownQuestions(questions, answers).map((q) => {
                const prev = record?.answers[q.code]
                return (
                  <QuestionField key={q.code} question={q} value={answers[q.code]} error={errors[q.code]}
                    keep={Array.isArray(prev) ? prev : typeof prev === 'string' ? [prev] : []}
                    onChange={(v) => { setAnswers((a) => ({ ...a, [q.code]: v })); setErrors(({ [q.code]: _, ...rest }) => rest) }} />
                )
              })}
            </div>
            <p className="text-[11px] text-slate-500"><span className="text-red-600">*</span> required</p>
          </>
        )}
      </section>}

      {review && set && (
        <section aria-labelledby="rv_title" className="space-y-3">
          <h3 id="rv_title" className="text-xs font-bold uppercase tracking-wider text-slate-700">Check before saving</h3>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">Call details</span>
              <button type="button" className="text-xs font-medium text-blue-700 hover:underline" onClick={() => goTo(1)}>Edit</button>
            </div>
            <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              {([
                ['Direction', direction === 'INBOUND' ? 'Inbound (customer called)' : 'Outbound (agent called)'],
                ['Team', teamLabel(team)],
                ['Category', categoryName],
                ['Agent', viewer.name],
                ['Call time (Yangon)', callTime.replace('T', ' ')],
                ['External call ID', extId.trim() || '—'],
              ] as const).map(([k, v]) => (
                <div key={k}>
                  <dt className="text-slate-500">{k}</dt>
                  <dd className="font-semibold text-slate-900">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="rounded-md border border-slate-200">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2">
              <span className="text-xs font-semibold text-slate-700">Answers · question set v{set.version_no}</span>
              <button type="button" className="text-xs font-medium text-blue-700 hover:underline" onClick={() => goTo(2)}>Edit</button>
            </div>
            {answered.length ? (
              <dl className="divide-y divide-slate-200 text-xs">
                {answered.map((q) => (
                  <div key={q.code} className="flex justify-between gap-4 px-3 py-2">
                    <dt className="text-slate-600">{q.label}</dt>
                    <dd className="text-right font-semibold text-slate-900">{answerText(q, answers[q.code])}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className="px-3 py-2 text-xs text-slate-500">No answers given.</p>}
          </div>
          {stale && activeNow && (
            <p className="text-[11px] text-slate-600">A newer version (v{activeNow.version_no}) was published after you opened this form. This call is saved under v{set.version_no}, as opened.</p>
          )}
        </section>
      )}

      {banner && (
        <div role="alert" className={`rounded-md border px-3 py-2 text-xs ${banner.code === 'validation' ? 'border-amber-200 bg-amber-50 text-amber-900' : banner.code === 'preview_ok' ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-red-200 bg-red-50 text-red-800'}`}>
          <p>{banner.message}</p>
          {banner.code === 'conflict' && onReloadRecord && (
            <Button className="mt-2" onClick={onReloadRecord}>Load the latest version</Button>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
        {!preview && (
          <button type="button" onClick={onCancel} disabled={saving}
            className="min-h-[36px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
        )}
        {wizard && step > 1 && (
          <button type="button" onClick={() => goTo((step - 1) as Step)} disabled={saving}
            className="min-h-[36px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">← Back</button>
        )}
        <button type="submit" disabled={saving || noCategory}
          className="min-h-[36px] rounded-md bg-[#1b4965] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14384f] disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? 'Saving…' : editing ? 'Save changes' : wizard && step < 3 ? 'Next →' : 'Save Call Record'}
        </button>
      </div>
    </form>
  )
}
