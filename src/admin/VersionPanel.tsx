import { useEffect, useState } from 'react'
import { adminApi, ApiError } from '../api/client'
import type { Question, QuestionInput, QuestionSetDetail, SpecStatus } from '../api/types'
import { moveItem, useDragSort } from '../shared/dragSort'
import { conditionText, liveQuestions, showYangon, teamLabel } from '../shared/form'
import { Button, Modal } from '../shared/ui'
import { QuestionEditor } from './QuestionEditor'

const inp = 'min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500'
const smallBtn = 'min-h-[32px] rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40'

export function StatusPill({ status, children }: { status: SpecStatus | 'ACTIVE_ITEM' | 'RETIRED_ITEM'; children?: React.ReactNode }) {
  const tone = {
    DRAFT: 'bg-amber-50 text-amber-700 border-amber-200',
    ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    RETIRED: 'bg-slate-100 text-slate-600 border-slate-300',
    ACTIVE_ITEM: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    RETIRED_ITEM: 'bg-slate-100 text-slate-500 border-slate-300',
  }[status]
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${tone}`}>{children ?? status.replace('_ITEM', '')}</span>
}

interface Props {
  detail: QuestionSetDetail
  /** Version number of the version a draft was copied from. */
  basedOnVersion?: number | null
  /** The category's draft and ACTIVE version (a category has at most one draft). */
  draftId: number | null
  activeId: number | null
  /** A retired category's versions are read-only. */
  categoryRetired: boolean
  onChanged: (d: QuestionSetDetail | null, message?: string) => void
  onCreateDraft: () => void
  onOpenVersion: (id: number) => void
  onPreview: () => void
}

/** One version: read-only when published; a draft can be edited and published. */
export function VersionPanel({ detail: d, basedOnVersion, draftId, activeId, categoryRetired, onChanged, onCreateDraft, onOpenVersion, onPreview }: Props) {
  const isDraft = d.status === 'DRAFT'
  const draft = isDraft && !categoryRetired
  const [note, setNote] = useState(d.change_note ?? '')
  const [editing, setEditing] = useState<Question | 'new' | null>(null)
  const [confirm, setConfirm] = useState<'publish' | 'discard' | null>(null)
  const [error, setError] = useState('')
  useEffect(() => { setNote(d.change_note ?? '') }, [d.id, d.change_note])

  const questions = (d.questions ?? []).slice().sort((a, b) => a.display_order - b.display_order)
  const run = async (fn: () => Promise<QuestionSetDetail | null>, message?: string) => {
    setError('')
    try {
      onChanged(await fn(), message)
    } catch (e) {
      // Field messages (a question's code, or show_when) say what to fix.
      setError(e instanceof ApiError
        ? [e.message, ...Object.entries(e.fields).map(([k, v]) => `${k}: ${v}`)].join(' ')
        : String(e))
    }
  }
  // Drag a row to reorder: sends the whole new order.
  const reorder = (from: number, to: number) => {
    const ids = moveItem(questions.map((q) => q.id), from, to)
    void run(() => adminApi.reorder(d.id, ids))
  }
  const drag = useDragSort(reorder, draft && questions.length > 1)
  const retire = (q: Question) => {
    const body: QuestionInput = { ...q, status: q.status === 'ACTIVE' ? 'RETIRED' : 'ACTIVE' }
    void run(() => adminApi.updateQuestion(d.id, q.id, body), q.status === 'ACTIVE' ? `Retired "${q.label}".` : `Restored "${q.label}".`)
  }
  const saveQuestion = async (body: QuestionInput) => {
    const isNew = editing === 'new'
    const next = isNew ? await adminApi.addQuestion(d.id, body) : await adminApi.updateQuestion(d.id, (editing as Question).id, body)
    setEditing(null)
    onChanged(next, isNew ? `Added "${body.label}" to the draft.` : `Saved "${body.label}".`)
  }
  const dirty = note !== (d.change_note ?? '')

  const sub = isDraft
    ? `Draft #${d.id} · created by ${d.created_by}${d.based_on_spec_id ? ` · based on version ${basedOnVersion ?? '?'} (spec #${d.based_on_spec_id})` : ' · first version of this category'}`
    : `Spec #${d.id} · published by ${d.published_by} at ${showYangon(d.published_at)}${d.retired_at ? ` · retired at ${showYangon(d.retired_at)}` : ''}`

  return (
    <section className="rounded-md border border-[#d1d9e4] bg-white shadow-sm">
      <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold text-slate-900">
            {d.category_name}
            {isDraft ? <StatusPill status="DRAFT" /> : <StatusPill status={d.status}>v{d.version_no} · {d.status}</StatusPill>}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            {sub}
            {!isDraft && d.change_note && <> · “{d.change_note}”</>}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {categoryRetired ? null : draft ? (
            <>
              <Button onClick={onPreview}>Preview</Button>
              <Button variant="danger" onClick={() => setConfirm('discard')}>Discard draft</Button>
              <button type="button" onClick={() => setConfirm('publish')}
                className="min-h-[36px] rounded-md bg-emerald-700 px-4 text-sm font-semibold text-white hover:bg-emerald-800">Publish</button>
            </>
          ) : d.status === 'ACTIVE' ? (
            draftId ? <Button variant="primary" onClick={() => onOpenVersion(draftId)}>Open draft</Button>
              : <Button variant="primary" onClick={onCreateDraft}>Create draft</Button>
          ) : activeId ? (
            <Button onClick={() => onOpenVersion(activeId)}>Go to active version</Button>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 px-4 py-3">
        {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{error}</p>}
        {categoryRetired ? (
          <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-600">
            This category is retired. Agents no longer see it; saved calls keep showing it. Restore it to change its questions.
          </p>
        ) : draft ? (
          <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-[1fr_auto]">
            <label className="block">
              <span className="mb-1 block font-mono text-[11px] text-slate-500">change note</span>
              <input id="d_note" className={inp} value={note} placeholder="What changed in this version (shown in version history)" onChange={(e) => setNote(e.target.value)} />
            </label>
            <Button disabled={!dirty} onClick={() => void run(() => adminApi.updateDraft(d.id, { change_note: note }), 'Draft saved.')}>Save</Button>
          </div>
        ) : (
          <p className="rounded-md border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Published versions cannot be edited. {d.status === 'ACTIVE' ? 'Create a draft to change the questions.' : 'Calls answered under this version keep its questions.'}
          </p>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="whitespace-nowrap border-y border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
              <th className="px-3 py-2">Order</th><th className="px-3 py-2">Question</th><th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Required</th><th className="px-3 py-2">In list</th><th className="px-3 py-2">Options</th>
              <th className="px-3 py-2">Status</th>{draft && <th className="px-3 py-2 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {questions.length === 0 && (
              <tr><td colSpan={8} className="p-6 text-center text-sm text-slate-500">No questions yet.{draft && ' Add the first one below.'}</td></tr>
            )}
            {questions.map((q, i) => {
              const published = d.published_codes.includes(q.code)
              const retired = q.status === 'RETIRED'
              return (
                <tr key={q.id} {...drag.rowProps(i)}
                  className={`align-top ${retired ? 'bg-slate-50/60 text-slate-400' : ''} ${drag.dragging === i ? 'opacity-40' : ''}
                    ${drag.dropLine(i) === 'before' ? 'shadow-[inset_0_2px_0_0_#2563eb]' : drag.dropLine(i) === 'after' ? 'shadow-[inset_0_-2px_0_0_#2563eb]' : ''}`}>
                  <td className="whitespace-nowrap px-3 py-3">
                    {draft ? (
                      <span className="flex items-center gap-1">
                        <span aria-hidden title="Drag to reorder" className="cursor-grab select-none px-0.5 text-base leading-none text-slate-400 hover:text-slate-600 active:cursor-grabbing">⠿</span>
                      </span>
                    ) : <span className="font-mono text-xs">{i + 1}</span>}
                  </td>
                  <td className="px-3 py-3">
                    <div className={`font-semibold ${retired ? 'line-through' : 'text-slate-900'}`}>{q.label}{q.required && <span className="text-red-600"> *</span>}</div>
                    <div className="text-xs text-slate-500"><span className="font-mono">{q.code}</span>{q.help_text && <> · {q.help_text}</>}</div>
                    {q.show_when && <div className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-900 ring-1 ring-amber-200">{conditionText(q.show_when, questions)}</div>}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono text-xs">{q.value_type}</td>
                  <td className="px-3 py-3">{q.required ? 'Yes' : 'No'}</td>
                  <td className="px-3 py-3">{q.show_in_list ? 'Yes' : 'No'}</td>
                  <td className="px-3 py-3 font-mono text-xs">{q.options.length ? `${q.options.filter((o) => o.status === 'ACTIVE').length}/${q.options.length}` : '–'}</td>
                  <td className="px-3 py-3"><StatusPill status={retired ? 'RETIRED_ITEM' : 'ACTIVE_ITEM'} /></td>
                  {draft && (
                    <td className="whitespace-nowrap px-3 py-3 text-right">
                      <span className="inline-flex gap-1">
                        <button type="button" className={smallBtn} onClick={() => setEditing(q)}>Edit</button>
                        {published
                          ? <button type="button" className={smallBtn} onClick={() => retire(q)}>{retired ? 'Restore' : 'Retire'}</button>
                          : <button type="button" className={`${smallBtn} text-red-700`} onClick={() => void run(() => adminApi.deleteQuestion(d.id, q.id), `Deleted "${q.label}".`)}>Delete</button>}
                      </span>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {draft && (
        <div className="px-4 py-3">
          <Button variant="primary" onClick={() => setEditing('new')}>+ Add question</Button>
        </div>
      )}

      <Modal open={!!editing} wide tone="navy" title={`${editing === 'new' ? 'Add question' : 'Edit question'} · Draft #${d.id}`} onClose={() => setEditing(null)}>
        {editing && <QuestionEditor question={editing === 'new' ? undefined : editing} publishedCodes={d.published_codes} questions={questions}
          takenCodes={[...questions.map((x) => x.code), ...d.published_codes].filter((c) => editing === 'new' || c !== editing.code)}
          onSave={saveQuestion} onCancel={() => setEditing(null)} />}
      </Modal>
      <Modal open={!!confirm} title={confirm === 'publish' ? 'Publish this draft?' : 'Discard this draft?'} onClose={() => setConfirm(null)}>
        <div className="space-y-3 text-sm">
          {confirm === 'publish'
            ? <p>New “{d.category_name}” calls of {teamLabel(d.team)} will answer these {liveQuestions(d).length} questions from now on. The version active now is retired; calls already saved under it keep its questions. A published version cannot be changed.</p>
            : <p>The draft and its questions are removed. Published versions are not affected.</p>}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setConfirm(null)}>Cancel</Button>
            <Button variant={confirm === 'publish' ? 'primary' : 'danger'} onClick={() => {
              const c = confirm
              setConfirm(null)
              void (c === 'publish'
                ? run(() => adminApi.publish(d.id), 'Published. New calls use this version now.')
                : run(async () => { await adminApi.discardDraft(d.id); return null }, 'Draft discarded.'))
            }}>{confirm === 'publish' ? 'Publish' : 'Discard'}</Button>
          </div>
        </div>
      </Modal>
    </section>
  )
}

