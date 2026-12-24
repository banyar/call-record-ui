import { useCallback, useEffect, useState } from 'react'
import { ApiError, MSG_UNAVAILABLE, widgetApi } from '../api/client'
import type { CallRecord, QuestionSet, TicketCallRecords } from '../api/types'
import { activeSetOf, answerText, offeredCategories, setTeams, showYangon, teamIndex, teamLabel } from '../shared/form'
import { Button, Modal, Spinner, Toasts, useToasts } from '../shared/ui'
import { CallForm } from './CallForm'
import { CallView } from './CallView'

type Dialog =
  | { kind: 'add' }
  | { kind: 'view'; record: CallRecord; set: QuestionSet }
  | { kind: 'edit'; record: CallRecord; set: QuestionSet }

const NAVY = 'bg-[#1b4965] text-white hover:bg-[#14384f]'

/** The "Phone calls" panel of an RT ticket: list, add, view and edit calls. */
export function PhoneCallsWidget({ ticketId }: { ticketId: number }) {
  const [data, setData] = useState<TicketCallRecords | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [open, setOpen] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [busy, setBusy] = useState(false)
  const [toasts, toast] = useToasts()

  const load = useCallback(async () => {
    try {
      const d = await widgetApi.list(ticketId)
      setTeams(d.teams ?? [])
      setData(d)
      setError(null)
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError({ status: 0, code: 'unavailable', message: MSG_UNAVAILABLE }))
    }
  }, [ticketId])

  useEffect(() => { void load() }, [load])

  // A PENDING record gets its RT history entry within seconds; look again
  // while any is pending.
  const pending = data?.records.filter((r) => r.rt_comment_status === 'PENDING').length ?? 0
  useEffect(() => {
    if (!pending) return
    const t = setInterval(() => void load(), 15_000)
    return () => clearInterval(t)
  }, [pending, load])

  const setOf = (r: CallRecord) => data?.question_sets[String(r.question_set_id)]
  const activeFor = (r: CallRecord) => data ? activeSetOf(data.categories, data.question_sets, r.category_id) : undefined
  const categoryName = (r: CallRecord) => r.category_name || data?.categories.find((c) => c.id === r.category_id)?.name || `#${r.category_id}`

  const openRecord = async (r: CallRecord, kind: 'view' | 'edit') => {
    setBusy(true)
    try {
      // GET writes the VIEW audit row and returns the record's own version.
      const { record, question_set } = await widgetApi.get(r.id)
      setDialog({ kind, record, set: question_set })
    } catch (e) {
      toast(e instanceof ApiError ? e.message : MSG_UNAVAILABLE, 'error')
    } finally {
      setBusy(false)
    }
  }

  const canAdd = !!data && data.viewer.teams.some((t) => offeredCategories(data.categories, data.question_sets, t).length > 0)

  const canWrite = !!data?.viewer.can_write
  const startAdd = () => {
    if (!canAdd) return toast('Your team has no category with a published question set yet. Ask a question admin to publish one.', 'error')
    setDialog({ kind: 'add' })
  }
  const addButton = canWrite && (
    <button type="button" onClick={startAdd}
      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-semibold shadow-sm sm:text-sm ${NAVY}`}>
      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
      Add Call Record
    </button>
  )

  let body
  if (error) {
    body = (
      <div className="p-6 text-center text-sm text-slate-600">
        <b className="mb-1 block text-slate-800">{error.message}</b>
        {error.status !== 401 && error.status !== 403 && <Button className="mt-2" onClick={() => void load()}>Try again</Button>}
      </div>
    )
  } else if (!data) {
    body = <div className="px-4"><Spinner /></div>
  } else if (data.records.length === 0) {
    body = (
      <div className="p-8 text-center">
        <p className="text-sm font-semibold text-slate-800">No phone calls logged on this ticket yet.</p>
        <p className="mt-1 text-xs text-slate-500">{canWrite ? 'Log a call to keep the Q&A with the ticket.' : 'You can view call records but not add or edit them.'}</p>
        {canWrite && <div className="mt-3">{addButton}</div>}
      </div>
    )
  } else {
    const rows = data.records.slice().sort((a, b) => a.call_started_at.localeCompare(b.call_started_at))
    body = (
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-2.5">Call Ref</th><th className="px-3 py-2.5">Direction</th><th className="px-3 py-2.5">Team</th><th className="px-3 py-2.5">Category</th>
              <th className="px-3 py-2.5">Agent</th><th className="px-3 py-2.5">Call time (Yangon)</th><th className="px-3 py-2.5">Summary</th>
              <th className="px-4 py-2.5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-xs sm:text-sm">
            {rows.map((r) => {
              const set = setOf(r)
              const preview = (set?.questions ?? []).filter((q) => q.show_in_list).sort((a, b) => a.display_order - b.display_order)
                .map((q) => answerText(q, r.answers[q.code])).filter(Boolean)
              const editable = canWrite && data.viewer.teams.includes(r.team)
              return (
                <tr key={r.id} className="align-top transition hover:bg-slate-50/90">
                  <td className="whitespace-nowrap px-4 py-3">
                    <div className="font-mono text-xs font-semibold text-[#1b4965]">{r.call_ref}</div>
                    {r.rt_comment_status === 'SENT'
                      ? <span className="text-[11px] text-slate-500">History: <span className="font-mono">TXN-{r.rt_transaction_id}</span></span>
                      : <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 text-[11px] font-semibold text-amber-800">history entry pending</span>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3"><DirectionBadge inbound={r.direction === 'INBOUND'} /></td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <TeamBadge team={r.team} />
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-medium text-slate-800">{categoryName(r)}</div>
                    <div className="mt-0.5 text-[11px] text-slate-500">question set v{set?.version_no ?? '?'}</div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3">
                    <div className="font-medium text-slate-800">{r.agent_display_name}</div>
                    {r.updated_by && <div className="text-[11px] text-slate-500">edited by {r.updated_by}, {showYangon(r.updated_at)}</div>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs text-slate-800">{showYangon(r.call_started_at)}</td>
                  <td className="max-w-xs px-3 py-3">
                    <div className="text-xs font-medium text-slate-800">{preview[0] ?? ''}</div>
                    <div className="truncate text-[11px] text-slate-500" title={preview.slice(1).join(' • ')}>{preview.slice(1).join(' • ')}</div>
                  </td>
                  <td className="space-x-1.5 whitespace-nowrap px-4 py-3 text-right">
                    <button type="button" disabled={busy} onClick={() => void openRecord(r, 'view')}
                      className="min-h-[32px] rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">View Q&amp;A</button>
                    {editable && (
                      <button type="button" disabled={busy} onClick={() => void openRecord(r, 'edit')}
                        className="min-h-[32px] rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100">Edit</button>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  const count = data?.records.length
  return (
    <section className="rounded-md border border-blue-200 bg-white shadow-sm ring-1 ring-blue-500/10" aria-labelledby="pc_title">
      <div className={`flex flex-col justify-between gap-3 rounded-t-md bg-gradient-to-r from-slate-50 to-blue-50/40 px-4 py-3 sm:flex-row sm:items-center ${open ? 'border-b border-slate-200' : 'rounded-b-md'}`}>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="pc_body" className="flex min-h-[44px] items-center gap-2.5 text-left">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#1b4965] text-white shadow-sm" aria-hidden>
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" /></svg>
          </span>
          <span>
            <span className="flex flex-wrap items-center gap-2">
              <span id="pc_title" className="text-base font-bold text-slate-900">Phone calls</span>
              {count !== undefined && <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-800">{count} {count === 1 ? 'record' : 'records'}</span>}
              {pending > 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">{pending} history {pending === 1 ? 'entry' : 'entries'} pending</span>}
              <span className="text-sm text-slate-500" aria-hidden>{open ? '▾ Hide' : '▸ Show'}</span>
            </span>
            <span className="block text-xs text-slate-500">Answers are stored in the Call Record Service. RT history gets one short internal comment per new call.</span>
          </span>
        </button>
        <div className="flex items-center gap-2">
          {data && !canWrite && (
            <span className="inline-flex items-center gap-1.5 rounded border border-slate-200 bg-slate-100 px-2.5 py-1.5 text-xs text-slate-600">
              <svg className="h-3.5 w-3.5 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
              You can view call records but not add or edit them.
            </span>
          )}
          {addButton}
        </div>
      </div>
      {open && <div id="pc_body">{body}</div>}

      {data && (
        <Modal open={dialog?.kind === 'add' || dialog?.kind === 'edit'} xl tone="navy"
          title={dialog?.kind === 'edit' ? `Edit ${dialog.record.call_ref}` : 'Add Call Record'}
          subtitle={dialog?.kind === 'edit'
            ? 'Saving updates this record only. No new RT history entry is written.'
            : 'Saving adds one internal comment to RT history (no email to the customer).'}
          onClose={() => setDialog(null)}>
          {dialog?.kind === 'add' && (
            <CallForm ticketId={ticketId} viewer={data.viewer} categories={data.categories} questionSets={data.question_sets}
              onCancel={() => setDialog(null)}
              onSaved={(rec) => { setDialog(null); toast(`Saved ${rec.call_ref}. Its RT history entry is being added.`, 'success'); setOpen(true); void load() }} />
          )}
          {dialog?.kind === 'edit' && (
            <CallForm key={dialog.record.row_version} ticketId={ticketId} viewer={data.viewer} questionSet={dialog.set} record={dialog.record}
              categories={data.categories} questionSets={data.question_sets}
              onCancel={() => setDialog(null)}
              onReloadRecord={() => void openRecord(dialog.record, 'edit')}
              onSaved={(rec) => { setDialog(null); toast(`Saved changes to ${rec.call_ref}.`, 'success'); void load() }} />
          )}
        </Modal>
      )}
      {data && dialog?.kind === 'view' && (
        <Modal open tone="dark" title="Call record" badge={dialog.record.call_ref} onClose={() => setDialog(null)}
          footer={<>
            {canWrite && data.viewer.teams.includes(dialog.record.team)
              ? <button type="button" onClick={() => setDialog({ ...dialog, kind: 'edit' })}
                  className="min-h-[36px] rounded border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100">Edit this record</button>
              : <span />}
            <button type="button" onClick={() => setDialog(null)} className="min-h-[36px] rounded bg-slate-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-slate-800">Close</button>
          </>}>
          <CallView record={dialog.record} questionSet={dialog.set} activeNow={activeFor(dialog.record)} />
        </Modal>
      )}
      <Toasts items={toasts} />
    </section>
  )
}

function DirectionBadge({ inbound }: { inbound: boolean }) {
  return inbound
    ? <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">↙ Inbound</span>
    : <span className="inline-flex items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">↗ Outbound</span>
}

// One colour per team, in the configured order; an unknown team is grey.
const TEAM_TONES = [
  'border-sky-200 bg-sky-50 text-sky-700',
  'border-purple-200 bg-purple-50 text-purple-700',
  'border-teal-200 bg-teal-50 text-teal-700',
  'border-orange-200 bg-orange-50 text-orange-700',
  'border-pink-200 bg-pink-50 text-pink-700',
  'border-lime-200 bg-lime-50 text-lime-800',
]

function TeamBadge({ team }: { team: CallRecord['team'] }) {
  const i = teamIndex(team)
  const tone = i < 0 ? 'border-slate-200 bg-slate-50 text-slate-600' : TEAM_TONES[i % TEAM_TONES.length]
  return <span className={`inline-flex rounded border px-2 py-0.5 text-xs font-semibold leading-4 ${tone}`}>{teamLabel(team)}</span>
}
