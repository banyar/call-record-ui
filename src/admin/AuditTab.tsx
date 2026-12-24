import { useCallback, useEffect, useState } from 'react'
import { adminApi, ApiError } from '../api/client'
import type { AuditEntry } from '../api/types'
import { showYangon } from '../shared/form'
import { Alert, Badge, Button, Spinner } from '../shared/ui'

const inp = 'rounded-md border border-slate-300 bg-white px-3 py-2 text-sm'
const ACTIONS = ['', 'CALL_LIST', 'CALL_VIEW', 'CALL_CREATE', 'CALL_UPDATE', 'CATEGORY_CREATE', 'CATEGORY_UPDATE', 'CATEGORY_RETIRE', 'CATEGORY_RESTORE',
  'SPEC_DRAFT', 'SPEC_UPDATE', 'SPEC_DISCARD', 'SPEC_PUBLISH', 'ADMIN_ACCESS']
const PAGE = 50

/** The append-only audit log, newest first, with filters and paging. */
export function AuditTab() {
  const [filter, setFilter] = useState({ ticket_id: '', actor: '', action: '' })
  const [rows, setRows] = useState<AuditEntry[] | null>(null)
  const [more, setMore] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async (beforeId?: number) => {
    setError('')
    try {
      const page = await adminApi.audit({ ...filter, before_id: beforeId, limit: PAGE })
      setRows((r) => (beforeId && r ? [...r, ...page] : page))
      setMore(page.length === PAGE)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e))
    }
  }, [filter])
  useEffect(() => { void load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setRows(null); void load() }}>
        <label className="text-xs font-semibold text-slate-700">Ticket<br /><input className={`${inp} w-28`} inputMode="numeric" value={filter.ticket_id} onChange={(e) => setFilter({ ...filter, ticket_id: e.target.value })} /></label>
        <label className="text-xs font-semibold text-slate-700">Actor<br /><input className={`${inp} w-36`} value={filter.actor} onChange={(e) => setFilter({ ...filter, actor: e.target.value })} /></label>
        <label className="text-xs font-semibold text-slate-700">Action<br />
          <select className="cr-select" value={filter.action} onChange={(e) => setFilter({ ...filter, action: e.target.value })}>
            {ACTIONS.map((a) => <option key={a} value={a}>{a || 'Any'}</option>)}
          </select>
        </label>
        <Button type="submit">Filter</Button>
      </form>
      {error && <Alert><p>{error}</p></Alert>}
      {!rows && !error && <Spinner />}
      {rows && (
        <div className="overflow-x-auto rounded-md border border-slate-200">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs text-slate-600">
              <tr><th className="p-2">When (Yangon)</th><th className="p-2">Actor</th><th className="p-2">Action</th><th className="p-2">Outcome</th><th className="p-2">Ticket / call / category / set</th><th className="p-2">Details</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.length === 0 && <tr><td colSpan={6} className="p-4 text-center text-slate-500">No entries.</td></tr>}
              {rows.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap p-2">{showYangon(r.occurred_at)}</td>
                  <td className="p-2">{r.actor ?? '—'}</td>
                  <td className="p-2 font-mono text-xs">{r.action}</td>
                  <td className="p-2"><Badge tone={r.outcome === 'SUCCESS' ? 'green' : r.outcome === 'DENIED' ? 'amber' : 'red'}>{r.outcome}</Badge></td>
                  <td className="p-2 text-xs">{[r.ticket_id && `#${r.ticket_id}`, r.call_record_id && `call ${r.call_record_id}`, r.category_id && `category ${r.category_id}`, r.question_set_id && `set ${r.question_set_id}`].filter(Boolean).join(' · ') || '—'}</td>
                  <td className="p-2 text-xs text-slate-600">
                    {r.reason}
                    {r.changes != null && <details><summary className="cursor-pointer">changes</summary><pre className="max-w-md overflow-x-auto whitespace-pre-wrap font-mono text-[11px]">{JSON.stringify(r.changes, null, 2)}</pre></details>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {more && rows && <Button onClick={() => void load(rows[rows.length - 1].id)}>Load older</Button>}
    </div>
  )
}
