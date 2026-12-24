import type { CallRecord, QuestionSet } from '../api/types'
import { answerText, showYangon, teamLabel } from '../shared/form'

/** One call, rendered with the questions of the version it was answered under. */
export function CallView({ record: r, questionSet: set, activeNow }: { record: CallRecord; questionSet: QuestionSet; activeNow?: QuestionSet }) {
  const questions = (set.questions ?? []).slice().sort((a, b) => a.display_order - b.display_order)
  const fields: [string, React.ReactNode][] = [
    ['Direction', r.direction === 'INBOUND' ? 'Inbound' : 'Outbound'],
    ['Team', teamLabel(r.team)],
    ['Category', r.category_name || set.category_name],
    ['Agent', r.agent_display_name],
    ['Call time (Yangon)', showYangon(r.call_started_at)],
    ['External call ID', r.external_call_id || '—'],
    ['RT history', r.rt_comment_status === 'SENT' ? <span className="font-mono">TXN-{r.rt_transaction_id}</span> : <span className="text-amber-700">history entry pending</span>],
  ]
  return (
    <div className="space-y-4 text-xs sm:text-sm">
      <dl className="grid grid-cols-2 gap-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-3">
        {fields.map(([k, v]) => (
          <div key={k}>
            <dt className="block text-slate-500">{k}</dt>
            <dd className={`font-bold text-slate-900 ${k.startsWith('Call time') || k.startsWith('External') ? 'font-mono' : ''}`}>{v}</dd>
          </div>
        ))}
      </dl>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">Answers (not copied to RT history)</h4>
          <span className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">{set.category_name || teamLabel(set.team)} · question set v{set.version_no}</span>
        </div>
        {activeNow && activeNow.id !== set.id && (
          <p className="mb-2 text-[11px] text-slate-500">
            Shown with the questions of v{set.version_no}, the version it was answered under. The active version is now v{activeNow.version_no}.
          </p>
        )}
        <dl className="divide-y divide-slate-200 rounded-md border border-slate-200 text-xs">
          {questions.map((q) => {
            const text = answerText(q, r.answers[q.code])
            if (!text && q.status === 'RETIRED') return null
            return (
              <div key={q.code} className="flex justify-between gap-4 p-2.5">
                <dt className="text-slate-600">{q.label}</dt>
                <dd className="text-right font-semibold text-slate-900">{text || <span className="font-normal text-slate-400">not answered</span>}</dd>
              </div>
            )
          })}
        </dl>
      </div>
      <p className="text-[11px] text-slate-500">
        Logged by {r.created_by} at {showYangon(r.created_at)}
        {r.updated_by && <> · last edited by {r.updated_by} at {showYangon(r.updated_at)}</>}. Opening this record is written to the service's audit log.
      </p>
    </div>
  )
}
