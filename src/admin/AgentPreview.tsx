import { useEffect, useState } from 'react'
import type { Answers, CategorySummary, QuestionSetDetail } from '../api/types'
import { checkAnswers, liveQuestions, MSG_VALIDATION, shownQuestions, teamLabel } from '../shared/form'
import { QuestionField } from '../shared/QuestionField'


/**
 * "Add Call Record" as an agent sees it: the team, the category dropdown
 * (the team's ACTIVE categories with an ACTIVE version) and the Q&A, with the
 * same checks. Nothing is saved. Picking another category opens it.
 */
export function AgentPreview({ categories, category: k, detail: d, onPickCategory }: {
  categories: CategorySummary[]
  category: CategorySummary
  detail: QuestionSetDetail | null
  onPickCategory?: (id: number) => void
}) {
  const choices = categories.filter((c) => c.team === k.team && c.status === 'ACTIVE' && c.active_id)
  const listed = !!d && d.status === 'ACTIVE' && choices.some((c) => c.id === k.id)
  const why = k.status === 'RETIRED' ? 'This category is retired, so agents do not see it in the list.'
    : !k.active_id ? 'This category has no ACTIVE version yet, so agents do not see it in the list. It shows once a version is published.'
      : d?.status === 'DRAFT' ? 'Agents do not see a draft yet. The form below is what they see once it is published.'
        : d?.status === 'RETIRED' ? 'This version is retired. Agents answer the ACTIVE version.' : ''
  const qs = d ? liveQuestions(d) : []
  const [answers, setAnswers] = useState<Answers>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [result, setResult] = useState<'ok' | 'bad' | null>(null)
  useEffect(() => { setAnswers({}); setErrors({}); setResult(null) }, [d?.id])

  const trySave = () => {
    const e = checkAnswers(qs, answers)
    setErrors(e)
    setResult(Object.keys(e).length ? 'bad' : 'ok')
  }
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        What an agent sees after "Add Call Record": the team, then a category, then its questions. The list shows only categories with an ACTIVE version.
        Retired questions and options are not shown; a question with a condition appears once the earlier answer matches. {why}
      </p>
      <div className="max-w-2xl overflow-hidden rounded-md border border-slate-200">
        <div className="bg-[#1b4965] px-4 py-2.5 text-sm font-bold text-white">
          Add Call Record · {k.name}{d && ` · ${d.status === 'DRAFT' ? 'Draft preview' : `v${d.version_no}`}`}
        </div>
        <div className="grid grid-cols-1 gap-3 border-b border-slate-200 p-4 sm:grid-cols-2">
          <div>
            <span className="mb-1 block text-xs font-semibold text-slate-700">Team</span>
            <div className="flex min-h-[36px] items-center rounded-md border border-slate-200 bg-slate-50 px-3 text-sm">
              {teamLabel(k.team)} <span className="ml-1 text-xs text-slate-500">(from RT group)</span>
            </div>
          </div>
          <label className="block text-xs font-semibold text-slate-700">Category <span className="text-red-600">*</span>
            <select className={`cr-select w-full ${listed ? '' : 'is-empty'}`} value={listed ? k.id : ''} onChange={(e) => e.target.value && onPickCategory?.(Number(e.target.value))}>
              {!listed && <option value="">Select…</option>}
              {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
        </div>
        <div className="space-y-3 p-4">
          {!d && <p className="text-sm text-slate-500">No questions in this category yet.</p>}
          {d && qs.length === 0 && <p className="text-sm text-slate-500">This version has no active questions yet.</p>}
          {shownQuestions(qs, answers).map((q) => (
            <QuestionField key={q.code} question={q} value={answers[q.code]} error={errors[q.code]}
              onChange={(v) => { setAnswers((a) => ({ ...a, [q.code]: v })); setErrors(({ [q.code]: _, ...rest }) => rest); setResult(null) }} />
          ))}
          {result === 'bad' && <p role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{MSG_VALIDATION}</p>}
          {result === 'ok' && <p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">All answers pass the checks. Nothing is saved in preview.</p>}
          {qs.length > 0 && (
            <button type="button" onClick={trySave}
              className="min-h-[36px] rounded-md bg-[#1b4965] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14384f]">Try save</button>
          )}
        </div>
      </div>
    </div>
  )
}
