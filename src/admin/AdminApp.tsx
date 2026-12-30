import { useCallback, useEffect, useState, type DragEvent } from 'react'
import { assertionPayload } from '../api/assertion'
import { adminApi, ApiError } from '../api/client'
import type { CategoryInput, CategorySummary, QuestionSet, QuestionSetDetail, Team } from '../api/types'
import { moveItem, useDragSort } from '../shared/dragSort'
import { setTeams, showYangon, teamLabel } from '../shared/form'
import { Button, Modal, Spinner, Toasts, useToasts } from '../shared/ui'
import { AgentPreview } from './AgentPreview'
import { AuditTab } from './AuditTab'
import { filterCategories } from './categoryFilter'
import { RETIRED_PAGE, retiredSummary, versionHistory } from './versionHistory'
import { StatusPill, VersionPanel } from './VersionPanel'

const inp = 'min-h-[36px] w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-normal disabled:bg-slate-100 disabled:text-slate-500'
const card = 'rounded-md border border-[#d1d9e4] bg-white shadow-sm'
const cardHead = 'border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600'
const COLLAPSED_KEY = 'call-record-admin:collapsed-teams'
const HIDE_RETIRED_KEY = 'call-record-admin:hide-retired'

// Which teams are collapsed in the left list: a per-browser convenience, so
// a blocked or empty storage just starts with every team open.
function loadCollapsed(): Team[] {
  try {
    const v = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is Team => typeof x === 'string') : []
  } catch {
    return []
  }
}
function saveCollapsed(teams: Team[]) {
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(teams))
  } catch {
    // Not remembered; the list still works.
  }
}

// Hide retired categories in the left list: on unless this browser turned it off.
function loadHideRetired(): boolean {
  try {
    return localStorage.getItem(HIDE_RETIRED_KEY) !== 'false'
  } catch {
    return true
  }
}

const errText = (e: unknown) => (e instanceof ApiError ? e.message : String(e))

/** Question admin: each team's categories, a category's version history, the selected version, agent preview and the audit log. */
export function AdminApp() {
  const [cats, setCats] = useState<CategorySummary[] | null>(null)
  const [teams, setTeamList] = useState<Team[]>([])
  const [configured, setConfigured] = useState<Team[]>([])
  const [collapsed, setCollapsedState] = useState<Team[]>(loadCollapsed)
  const setCollapsed = useCallback((next: Team[]) => { setCollapsedState(next); saveCollapsed(next) }, [])
  const toggleTeam = (team: Team) => setCollapsed(collapsed.includes(team) ? collapsed.filter((t) => t !== team) : [...collapsed, team])
  const [query, setQuery] = useState('')
  const [hideRetired, setHideRetiredState] = useState(loadHideRetired)
  const setHideRetired = (v: boolean) => {
    setHideRetiredState(v)
    try { localStorage.setItem(HIDE_RETIRED_KEY, String(v)) } catch { /* not remembered */ }
  }
  const [error, setError] = useState<ApiError | null>(null)
  const [catId, setCatId] = useState<number | null>(null)
  const [detail, setDetail] = useState<QuestionSetDetail | null>(null)
  const [loadingId, setLoadingId] = useState<number | null>(null)
  const [tab, setTab] = useState<'preview' | 'audit'>('preview')
  const [catEdit, setCatEdit] = useState<{ id?: number; team: Team; name: string; description: string } | null>(null)
  const [catRetire, setCatRetire] = useState(false)
  const [toasts, toast] = useToasts()
  const [previewOpen, setPreviewOpen] = useState(false)
  const me = assertionPayload()

  const loadCats = useCallback(async () => {
    try {
      const [t, c] = await Promise.all([adminApi.listTeams(), adminApi.listCategories()])
      setTeams(t)
      // Configured teams first; then any team a category still has that is no longer configured.
      const codes = t.map((x) => x.team)
      setConfigured(codes)
      setTeamList([...codes, ...[...new Set(c.map((x) => x.team))].filter((x) => !codes.includes(x))])
      setCats(c)
      setError(null)
      return c
    } catch (e) {
      setError(e instanceof ApiError ? e : new ApiError({ status: 0, code: 'unavailable', message: String(e) }))
      return null
    }
  }, [])

  const [moving, setMoving] = useState(false)
  // Drag a category to reorder: sends the team's whole new order (also the agents' dropdown order).
  const [dragTeam, setDragTeam] = useState<Team | null>(null)
  const reorderCategory = async (team: Team, from: number, to: number) => {
    if (!cats || moving) return
    const ids = moveItem(cats.filter((c) => c.team === team).map((c) => c.id), from, to)
    setMoving(true)
    try {
      setCats(await adminApi.reorderCategories({ team, ids }))
    } catch (e) {
      toast(errText(e), 'error')
      await loadCats()
    } finally {
      setMoving(false)
    }
  }
  const catDrag = useDragSort((from, to) => { if (dragTeam) void reorderCategory(dragTeam, from, to) }, !moving)
  const catRowProps = (team: Team, i: number, can: boolean) => {
    if (!can) return {}
    const p = catDrag.rowProps(i)
    return {
      ...p,
      onDragStart: (e: DragEvent) => { setDragTeam(team); p.onDragStart?.(e) },
      // A row of another team is no drop target.
      onDragOver: (e: DragEvent) => { if (dragTeam === team) p.onDragOver?.(e) },
      onDrop: (e: DragEvent) => { if (dragTeam === team) p.onDrop?.(e) },
      onDragEnd: () => { setDragTeam(null); p.onDragEnd?.() },
    }
  }

  const openVersion = useCallback(async (id: number) => {
    setLoadingId(id)
    try {
      setDetail(await adminApi.getVersion(id))
    } catch (e) {
      toast(errText(e), 'error')
    } finally {
      setLoadingId(null)
    }
  }, [toast])

  // A category opens on its ACTIVE version, else its draft, else its newest version.
  const openCategory = useCallback((c: CategorySummary) => {
    setCatId(c.id)
    // A category opened from elsewhere (preview, a new category) shows in the list.
    setCollapsedState((cur) => {
      if (!cur.includes(c.team)) return cur
      const next = cur.filter((t) => t !== c.team)
      saveCollapsed(next)
      return next
    })
    const id = c.active_id ?? c.draft_id ?? c.versions[0]?.id
    if (id) void openVersion(id)
    else setDetail(null)
  }, [openVersion])

  useEffect(() => {
    void loadCats().then((c) => { if (c?.length) openCategory(c[0]) })
  }, [loadCats, openCategory])

  const current = cats?.find((c) => c.id === catId)
  const catOff = current?.status === 'RETIRED'
  const versionNo = (id: number | null | undefined) => current?.versions.find((v) => v.id === id)?.version_no
  // Retired versions shown in the history; back to one page when another category opens.
  const [shownRetired, setShownRetired] = useState(RETIRED_PAGE)
  useEffect(() => setShownRetired(RETIRED_PAGE), [catId])
  const history = current ? versionHistory(current.versions, shownRetired, detail?.id) : { visible: [], hidden: 0 }
  // Retired versions sit in a group that starts closed, and opens by itself
  // when the version being looked at is a retired one.
  const [retiredOpen, setRetiredOpen] = useState(false)
  useEffect(() => setRetiredOpen(false), [catId])
  useEffect(() => { if (detail?.status === 'RETIRED') setRetiredOpen(true) }, [detail?.id, detail?.status])
  const retired = current ? retiredSummary(current.versions) : { count: 0, range: '' }

  const changed = async (d: QuestionSetDetail | null, message?: string) => {
    if (message) toast(message, 'success')
    const c = await loadCats()
    if (d) {
      setCatId(d.category_id)
      setDetail(d)
    } else {
      // Discarded: back to the category's active version.
      const cur = c?.find((x) => x.id === catId)
      if (cur) openCategory(cur)
      else setDetail(null)
    }
  }

  const startDraft = async (body: Parameters<typeof adminApi.createDraft>[0], basedOn?: number | null) => {
    try {
      const d = await adminApi.createDraft(body)
      await changed(d, basedOn ? `Draft #${d.id} created from version ${basedOn}. Agents still see the active version.` : 'Draft started. Add questions, then publish it.')
    } catch (e) {
      toast(errText(e), 'error')
    }
  }

  const saveCategory = async (input: CategoryInput, id?: number) => {
    const c = id ? await adminApi.updateCategory(id, input) : await adminApi.createCategory(input)
    setCatEdit(null)
    toast(id ? 'Category saved. Saved calls show the new name too.' : `Category “${c.name}” created. Create its first draft to add questions.`, 'success')
    await loadCats()
    if (id) setDetail((d) => (d && d.category_id === id ? { ...d, category_name: c.name } : d))
    else openCategory(c)
  }

  const setCategoryStatus = async (retire: boolean) => {
    if (!current) return
    try {
      const c = retire ? await adminApi.retireCategory(current.id) : await adminApi.restoreCategory(current.id)
      toast(retire ? `“${c.name}” retired. Agents no longer see it; saved calls keep it.` : `“${c.name}” restored.${c.active_id ? ' Agents see it again.' : ''}`, retire ? 'info' : 'success')
      await loadCats()
    } catch (e) {
      toast(errText(e), 'error')
    }
  }

  if (error) {
    return <Page who={me.name}><div className={`${card} p-6 text-center text-sm`}><b className="text-slate-800">{error.message}</b></div></Page>
  }
  return (
    <Page who={me.name}>
      {!cats ? <Spinner /> : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[17rem_1fr]">
          <aside className="space-y-4">
            <div className={card}>
              <div className={`${cardHead} flex items-center justify-between gap-2`}>
                <span>Teams &amp; categories</span>
                {teams.length > 0 && (
                  <button type="button" className="text-[11px] font-semibold normal-case tracking-normal text-blue-700 hover:underline"
                    onClick={() => setCollapsed(collapsed.length >= teams.length ? [] : [...teams])}>
                    {collapsed.length >= teams.length ? 'Expand all' : 'Collapse all'}
                  </button>
                )}
              </div>
              {teams.length > 0 && (
                <div className="space-y-2 border-b border-slate-100 p-3">
                  <input type="search" aria-label="Search categories" placeholder="Search categories / ရှာရန်" className={inp}
                    value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && setQuery('')} />
                  <label className="flex items-center gap-2 text-xs text-slate-600">
                    <input type="checkbox" checked={hideRetired} onChange={(e) => setHideRetired(e.target.checked)} /> Hide retired
                  </label>
                </div>
              )}
              {teams.length === 0 && <p className="p-3 text-sm text-slate-500">No teams configured. Set CALL_RECORD_TEAM_GROUPS on the API.</p>}
              {teams.map((team) => {
                const all = cats.filter((c) => c.team === team)
                const mine = filterCategories(all, query, hideRetired, catId)
                // Reorder needs the whole team in view, or the order would skip hidden ones.
                const filtered = mine.length !== all.length
                const retiredHidden = hideRetired ? all.filter((c) => c.status === 'RETIRED' && c.id !== catId).length : 0
                const open = query.trim() !== '' || !collapsed.includes(team)
                const listId = `team-${team}`
                return (
                  <div key={team} className="border-b border-slate-100 last:border-b-0">
                    <div className={`flex items-center justify-between gap-2 px-3 ${open ? 'pb-1 pt-3' : 'py-2.5'}`}>
                      <button type="button" onClick={() => toggleTeam(team)} aria-expanded={open} aria-controls={listId}
                        className="flex min-h-[28px] min-w-0 items-center gap-1.5 rounded text-left text-xs font-bold uppercase tracking-wide text-slate-500 hover:text-slate-800">
                        <span aria-hidden className="w-3 text-slate-400">{open ? '▾' : '▸'}</span>
                        <span className="truncate">{teamLabel(team)}</span>
                        <span className="rounded-full bg-slate-100 px-1.5 text-[10px] font-semibold normal-case tracking-normal text-slate-500">{filtered ? `${mine.length}/${all.length}` : all.length}</span>
                      </button>
                      {configured.includes(team) ? <button type="button" aria-label={`New category for ${teamLabel(team)}`}
                        className="min-h-[28px] rounded border border-slate-300 bg-white px-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        onClick={() => setCatEdit({ team, name: '', description: '' })}>+ New category</button> : <span className="text-[11px] text-slate-400">not configured</span>}
                    </div>
                    <ul id={listId} hidden={!open} className="space-y-1 p-2 pt-1">
                      {mine.map((c, i) => {
                        const can = mine.length > 1 && !filtered
                        const line = dragTeam === team ? catDrag.dropLine(i) : null
                        return (
                        <li key={c.id} {...catRowProps(team, i, can)}
                          className={`flex items-stretch gap-1 rounded-md ${dragTeam === team && catDrag.dragging === i ? 'opacity-40' : ''}
                            ${line === 'before' ? 'shadow-[0_-2px_0_0_#2563eb]' : line === 'after' ? 'shadow-[0_2px_0_0_#2563eb]' : ''}`}>
                          {can && <span aria-hidden title="Drag to reorder" className="cursor-grab select-none flex items-center px-0.5 text-base leading-none text-slate-400 hover:text-slate-600 active:cursor-grabbing">⠿</span>}
                          <div className="min-w-0 flex-1"><CategoryButton c={c} selected={c.id === catId} onClick={() => openCategory(c)} /></div>
                        </li>
                        )
                      })}
                      {all.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No categories yet.</li>}
                      {all.length > 0 && mine.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">{query.trim() ? 'No matching categories.' : 'Every category of this team is retired.'}</li>}
                      {(retiredHidden > 0 || (filtered && all.length > 1)) && (
                        <li className="px-3 pt-1 text-[11px] text-slate-500">
                          {retiredHidden > 0 && <>{retiredHidden} retired hidden · <button type="button" className="text-blue-700 hover:underline" onClick={() => setHideRetired(false)}>Show</button>{filtered && '. '}</>}
                          {filtered && 'Clear the search and show retired ones to reorder.'}
                        </li>
                      )}
                    </ul>
                  </div>
                )
              })}
            </div>

            {current && (
              <div className={card}>
                <div className={cardHead}>Version history · {current.name}</div>
                <ul className="space-y-1 p-2">
                  {history.visible.filter((v) => v.status !== 'RETIRED').map((v) => (
                    <li key={v.id}>
                      <VersionButton v={v} selected={detail?.id === v.id} loading={loadingId === v.id}
                        basedOn={versionNo(v.based_on_spec_id)} onClick={() => void openVersion(v.id)} />
                    </li>
                  ))}
                  {current.versions.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No versions yet.</li>}
                  {retired.count > 0 && (
                    <li>
                      <button type="button" aria-expanded={retiredOpen} onClick={() => setRetiredOpen((o) => !o)}
                        className="flex min-h-[36px] w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs font-semibold text-slate-600 hover:bg-slate-50">
                        <span aria-hidden className={`inline-block transition-transform motion-reduce:transition-none ${retiredOpen ? 'rotate-90' : ''}`}>▸</span>
                        Retired ({retired.count})
                        <span className="ml-auto font-normal text-slate-400">{retired.range}</span>
                      </button>
                    </li>
                  )}
                  {retiredOpen && history.visible.filter((v) => v.status === 'RETIRED').map((v) => (
                    <li key={v.id} className="pl-3">
                      <VersionButton v={v} selected={detail?.id === v.id} loading={loadingId === v.id}
                        basedOn={versionNo(v.based_on_spec_id)} onClick={() => void openVersion(v.id)} />
                    </li>
                  ))}
                  {retiredOpen && history.hidden > 0 && (
                    <li className="pt-1 pl-4 pr-1">
                      <button type="button" className="w-full rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                        onClick={() => setShownRetired((n) => n + RETIRED_PAGE)}>
                        Show older versions ({history.hidden})
                      </button>
                    </li>
                  )}
                </ul>
              </div>
            )}
          </aside>

          <div className="min-w-0 space-y-4">
            {!current ? (
              <div className={`${card} p-6 text-sm text-slate-500`}>{loadingId ? <Spinner /> : 'Pick a category on the left.'}</div>
            ) : (
              <>
                <CategoryBar c={current} onRename={() => setCatEdit({ id: current.id, team: current.team, name: current.name, description: current.description })}
                  onRetire={() => setCatRetire(true)} onRestore={() => void setCategoryStatus(false)} />
                {current.versions.length === 0 ? (
                  <section className={`${card} p-6`}>
                    <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900">{current.name} <StatusPill status="RETIRED">no version</StatusPill></h2>
                    {current.description && <p className="mt-1 text-xs text-slate-500">{current.description}</p>}
                    {catOff ? (
                      <p className="mt-4 text-sm text-slate-600">A retired category cannot get a new version. Restore it first.</p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        <p className="text-sm text-slate-600">This category has no version yet, so agents do not see it in their category list. Create a draft, add questions, then publish it.</p>
                        <Button variant="primary" onClick={() => void startDraft({ category_id: current.id })}>Create first draft</Button>
                      </div>
                    )}
                  </section>
                ) : !detail || detail.category_id !== current.id ? (
                  <div className={`${card} p-6`}><Spinner /></div>
                ) : (
                  <VersionPanel key={detail.id} detail={detail} basedOnVersion={versionNo(detail.based_on_spec_id)}
                    draftId={current.draft_id} activeId={current.active_id} categoryRetired={catOff}
                    onChanged={(d, m) => void changed(d, m)}
                    onCreateDraft={() => void startDraft({ based_on_spec_id: detail.id }, detail.version_no)}
                    onOpenVersion={(id) => void openVersion(id)}
                    onPreview={() => setPreviewOpen(true)} />
                )}
              </>
            )}

            <div className={card}>
              <div role="tablist" className="flex gap-1 border-b border-slate-200 px-3">
                {([['preview', 'Agent preview'], ['audit', 'Audit log']] as const).map(([t, label]) => (
                  <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
                    className={`-mb-px border-b-2 px-3 py-2.5 text-sm font-medium ${tab === t ? 'border-[#1b4965] text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'}`}>
                    {label}
                  </button>
                ))}
              </div>
              <div className="p-4">
                {tab === 'audit' ? <AuditTab /> : current
                  ? <AgentPreview categories={cats} category={current} detail={detail?.category_id === current.id ? detail : null} onPickCategory={(id) => { const c = cats.find((x) => x.id === id); if (c) openCategory(c) }} />
                  : <p className="text-sm text-slate-500">Pick a category to preview.</p>}
              </div>
            </div>
          </div>
        </div>
      )}

      <Modal open={!!catEdit} tone="navy" title={catEdit?.id ? 'Rename category' : 'New category'}
        subtitle={catEdit?.id ? undefined : 'Agents see it once its first version is published.'} onClose={() => setCatEdit(null)}>
        {catEdit && <CategoryForm teams={configured} initial={catEdit} onCancel={() => setCatEdit(null)} onSave={saveCategory} />}
      </Modal>
      <Modal open={catRetire} title={`Retire “${current?.name ?? ''}”?`} onClose={() => setCatRetire(false)}>
        <div className="space-y-3 text-sm">
          <p>Agents no longer see this category on new calls. Saved calls keep it and still show their answers. You can restore it later.</p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setCatRetire(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => { setCatRetire(false); void setCategoryStatus(true) }}>Retire category</Button>
          </div>
        </div>
      </Modal>
      <Modal open={previewOpen && !!detail && !!current} wide title="Agent preview"
        subtitle="What an agent sees under Add Call Record. Nothing is saved." onClose={() => setPreviewOpen(false)}>
        {previewOpen && detail && current && <AgentPreview categories={cats ?? []} category={current} detail={detail} />}
      </Modal>
      <Toasts items={toasts} />
    </Page>
  )
}

function CategoryButton({ c, selected, onClick }: { c: CategorySummary; selected: boolean; onClick: () => void }) {
  const off = c.status === 'RETIRED'
  const active = c.versions.find((v) => v.id === c.active_id)
  return (
    <button type="button" onClick={onClick} aria-current={selected}
      className={`flex w-full items-start justify-between gap-2 rounded-md border px-3 py-2 text-left ${selected ? 'border-blue-400 bg-blue-50' : 'border-transparent hover:bg-slate-50'} ${off ? 'opacity-60' : ''}`}>
      <span className="min-w-0">
        <span className={`block text-sm text-slate-900 ${off ? 'line-through' : ''}`}>{c.name}</span>
        <span className="block truncate text-[11px] text-slate-500">{off ? 'Category retired' : c.description}</span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-1">
        {off ? <span className="rounded-full bg-slate-100 px-1.5 text-[11px] font-bold text-slate-600">RETIRED</span> : (
          <>
            {active && <span className="rounded-full bg-emerald-50 px-1.5 text-[11px] font-bold text-emerald-700">v{active.version_no}</span>}
            {c.draft_id && <span className="rounded-full bg-amber-50 px-1.5 text-[11px] font-bold text-amber-700">draft</span>}
            {!active && !c.draft_id && <span className="rounded-full bg-slate-100 px-1.5 text-[11px] font-bold text-slate-500">no version</span>}
          </>
        )}
      </span>
    </button>
  )
}

/** Breadcrumb and the category's own actions. */
function CategoryBar({ c, onRename, onRetire, onRestore }: { c: CategorySummary; onRename: () => void; onRetire: () => void; onRestore: () => void }) {
  const off = c.status === 'RETIRED'
  return (
    <div className={`${card} flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between`}>
      <div className="text-sm text-slate-600">
        {teamLabel(c.team)} › <b className="text-slate-900">{c.name}</b> <span className="font-mono text-xs text-slate-400">(call_category #{c.id} · {c.code})</span>
        {off && <span className="ml-2"><StatusPill status="RETIRED" /></span>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-400">Category</span>
        <Button onClick={onRename}>Rename</Button>
        {off ? <Button onClick={onRestore}>Restore category</Button> : <Button variant="danger" onClick={onRetire}>Retire category</Button>}
      </div>
    </div>
  )
}

function VersionButton({ v, selected, loading, basedOn, onClick }: { v: QuestionSet; selected: boolean; loading: boolean; basedOn?: number | null; onClick: () => void }) {
  const draft = v.status === 'DRAFT'
  return (
    <button type="button" onClick={onClick} aria-current={selected}
      className={`flex w-full items-start justify-between gap-2 rounded-md border px-3 py-2 text-left ${selected ? 'border-blue-400 bg-blue-50' : 'border-transparent hover:bg-slate-50'}`}>
      <span className="min-w-0">
        <span className="block text-sm text-slate-900">{draft ? 'Draft' : `Version ${v.version_no}`}{loading && ' …'}</span>
        <span className="block text-[11px] text-slate-500">
          {draft ? `${v.based_on_spec_id ? `based on v${basedOn ?? '?'}` : 'first version'} · ${v.created_by}` : `${v.published_by} · ${showYangon(v.published_at)}`}
        </span>
      </span>
      <StatusPill status={v.status} />
    </button>
  )
}

function CategoryForm({ teams, initial, onSave, onCancel }: {
  teams: Team[]
  initial: { id?: number; team: Team; name: string; description: string }
  onSave: (input: CategoryInput, id?: number) => Promise<void>
  onCancel: () => void
}) {
  const [team, setTeam] = useState<Team>(initial.team)
  const [name, setName] = useState(initial.name)
  const [description, setDescription] = useState(initial.description)
  const [err, setErr] = useState<{ message: string; fields: Record<string, string> } | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await onSave({ team, name: name.trim(), description: description.trim() }, initial.id)
    } catch (x) {
      setErr(x instanceof ApiError ? { message: x.message, fields: x.fields } : { message: String(x), fields: {} })
    } finally {
      setBusy(false)
    }
  }
  const fieldErr = (k: string) => err?.fields[k] && <span className="mt-1 block text-xs font-normal text-red-700">{err.fields[k]}</span>
  return (
    <form className="space-y-3" onSubmit={(e) => void submit(e)}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="block text-xs font-semibold text-slate-700">Team *
          <select className="cr-select w-full" value={team} disabled={!!initial.id} onChange={(e) => setTeam(e.target.value as Team)}>
            {teams.map((t) => <option key={t} value={t}>{teamLabel(t)}</option>)}
          </select>
          <span className="mt-1 block text-[11px] font-normal text-slate-500">{initial.id ? 'A category’s team cannot change.' : 'The category is for this team’s agents.'}</span>
          {fieldErr('team')}
        </label>
        <label className="block text-xs font-semibold text-slate-700">Category name *
          <input className={inp} value={name} required maxLength={150} placeholder="e.g. Billing enquiry" onChange={(e) => setName(e.target.value)} />
          <span className="mt-1 block text-[11px] font-normal text-slate-500">Agents pick it by this name. The code is made from it.</span>
          {fieldErr('name')}
        </label>
      </div>
      <label className="block text-xs font-semibold text-slate-700">Description
        <input className={inp} value={description} maxLength={500} placeholder="When agents should pick this category (optional)" onChange={(e) => setDescription(e.target.value)} />
        {fieldErr('description')}
      </label>
      {err && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">{err.message}</p>}
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" disabled={busy}>{initial.id ? 'Save' : 'Create category'}</Button>
      </div>
    </form>
  )
}

function Page({ who, children }: { who?: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#f3f5f8] font-sans text-slate-800">
      <header className="bg-[#1b3a57] text-white shadow">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="rounded bg-white/15 px-1.5 py-1 font-mono text-[11px] font-bold">CRS</span>
            <h1 className="text-base font-bold">Call Record Service · Question Admin</h1>
          </div>
          {who && <span className="text-xs text-slate-300">Signed in as <b className="text-white">{who}</b></span>}
        </div>
      </header>
      <main className="mx-auto max-w-7xl p-4">{children}</main>
    </div>
  )
}
