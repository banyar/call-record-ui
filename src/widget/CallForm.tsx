import { useMemo, useState } from 'react'
import { ApiError, widgetApi } from '../api/client'
import type { Answers, CallRecord, Direction, QuestionSet, Team, TicketCategory, Viewer } from '../api/types'
import {
  activeSetOf, checkAnswers, cleanAnswers, fromYangonInput, liveQuestions, MSG_VALIDATION, nowYangonInput, offeredCategories, shownQuestions, teamLabel, toYangonInput,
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
}

const sel = 'min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'
const lbl = 'mb-1 block text-xs font-semibold text-slate-700'
const box = 'min-h-[36px] rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900'
const bad = 'outline-2 outline-offset-1 outline-red-600'

/** Add or edit a call: the fixed envelope, then the questions of one version. */
export function CallForm({ ticketId, viewer, questionSet, categories, questionSets, activeNow, record, onSaved, onReloadRecord, onCancel }: Props) {
  const editing = !!record
  const [team, setTeam] = useState<Team>(record?.team ?? viewer.teams.find((t) => offeredCategories(categories, questionSets, t).length) ?? viewer.teams[0])
  const [direction, setDirection] = useState<Direction>(record?.direction ?? 'OUTBOUND')
  // One category per call, fixed after save. On add the agent picks it; its
  // ACTIVE version is pinned when picked (PRD Flow 1).
  const [categoryId, setCategoryId] = useState<number>(record?.category_id ?? 0)
  const [set, setSet] = useState<QuestionSet | undefined>(questionSet)
  const [callTime, setCallTime] = useState(record ? toYangonInput(record.call_started_at) : nowYangonInput())
  const [extId, setExtId] = useState(record?.external_call_id ?? '')
  const [answers, setAnswers] = useState<Answers>(record?.answers ?? {})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [banner, setBanner] = useState<{ code: string; message: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const offered = useMemo(() => offeredCategories(categories, questionSets, team), [categories, questionSets, team])
  const questions = useMemo(() => liveQuestions(set), [set])

  const pickCategory = (id: number) => {
    if (editing) return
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
    pickCategory(0)
  }

  const save = async () => {
    const fieldErrors = checkAnswers(questions, answers, record?.answers)
    if (!callTime) fieldErrors.call_started_at = 'Enter the call time.'
    if (!categoryId || !set) fieldErrors.category_id = 'Choose a category.'
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length || !set) {
      setBanner({ code: 'validation', message: MSG_VALIDATION })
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
    } finally {
      setSaving(false)
    }
  }

  const stale = !editing && set && activeNow && activeNow.id !== set.id && activeNow.category_id === set.category_id
  const categoryName = record?.category_name ?? offered.find((c) => c.id === categoryId)?.name ?? ''
  const noCategory = !editing && offered.length === 0
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save() }} noValidate>
      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
        <div>
          <label htmlFor="f_direction" className={lbl}>Call direction <span className="text-red-600">*</span></label>
          <select id="f_direction" className="cr-select w-full" value={direction}
            onChange={(e) => setDirection(e.target.value as Direction)}>
            <option value="INBOUND">Inbound (customer called)</option>
            <option value="OUTBOUND">Outbound (agent called)</option>
          </select>
        </div>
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
        <div>
          {editing ? (
            <>
              <span className={lbl}>Category</span>
              <div className={box}>{categoryName} <span className="text-xs text-slate-500">(fixed after save)</span></div>
            </>
          ) : (
            <>
              <label htmlFor="f_category" className={lbl}>Category <span className="text-red-600">*</span></label>
              <select id="f_category" className={`cr-select w-full ${categoryId ? '' : 'is-empty'}`} value={categoryId || ''} title={categoryName || undefined}
                aria-invalid={!!errors.category_id || undefined} disabled={noCategory} onChange={(e) => pickCategory(Number(e.target.value) || 0)}>
                <option value="">Select…</option>
                {offered.map((c) => <option key={c.id} value={c.id} title={c.description}>{c.name}</option>)}
              </select>
              {errors.category_id && <p className="mt-0.5 text-[11px] text-red-600">{errors.category_id}</p>}
            </>
          )}
        </div>
        <div>
          <span className={lbl}>Agent</span>
          <div className={box}>{record?.agent_display_name ?? viewer.name}</div>
        </div>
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
      </div>

      <section aria-labelledby="qa_title" className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3.5">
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
      </section>

      {banner && (
        <div role="alert" className={`rounded-md border px-3 py-2 text-xs ${banner.code === 'validation' ? 'border-amber-200 bg-amber-50 text-amber-900' : 'border-red-200 bg-red-50 text-red-800'}`}>
          <p>{banner.message}</p>
          {banner.code === 'conflict' && onReloadRecord && (
            <Button className="mt-2" onClick={onReloadRecord}>Load the latest version</Button>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
        <button type="button" onClick={onCancel} disabled={saving}
          className="min-h-[36px] rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
        <button type="submit" disabled={saving || noCategory}
          className="min-h-[36px] rounded-md bg-[#1b4965] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14384f] disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? 'Saving…' : editing ? 'Save changes' : 'Save Call Record'}
        </button>
      </div>
    </form>
  )
}
