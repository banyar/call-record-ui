import type { CategorySummary, QuestionSet, QuestionSetDetail, TicketCategory } from '../api/types'
import { CallForm } from '../widget/CallForm'

/**
 * "Add Call Record" as an agent sees it: the agent's own form (CallForm), with
 * the team's categories as cards and the steps the team uses, and the same
 * checks. Nothing is saved. Picking another category opens it in the admin.
 */
export function AgentPreview({ categories, category: k, detail: d, onPickCategory }: {
  categories: CategorySummary[]
  category: CategorySummary
  detail: QuestionSetDetail | null
  onPickCategory?: (id: number) => void
}) {
  const why = k.status === 'RETIRED' ? 'This category is retired, so agents do not see it in the list.'
    : !k.active_id ? 'This category has no ACTIVE version yet, so agents do not see it in the list. It shows once a version is published.'
      : d?.status === 'DRAFT' ? 'Agents do not see a draft yet. The form below is what they see once it is published.'
        : d?.status === 'RETIRED' ? 'This version is retired. Agents answer the ACTIVE version.' : ''
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        What an agent sees after "Add Call Record", with the same form, cards and steps. The cards show only categories with an ACTIVE version.
        Retired questions and options are not shown; a question with a condition appears once the earlier answer matches. {why}
      </p>
      <div className="max-w-3xl overflow-hidden rounded-md border border-slate-200">
        <div className="bg-[#1b4965] px-4 py-2.5 text-sm font-bold text-white">
          Add Call Record · {k.name}{d && ` · ${d.status === 'DRAFT' ? 'Draft preview' : `v${d.version_no}`}`}
        </div>
        <div className="p-4">
          {d ? (
            <CallForm key={d.id} preview ticketId={0} initialCategoryId={k.id} onPickOther={onPickCategory}
              viewer={{ user: 'preview', name: 'Agent (preview)', teams: [k.team], can_write: true }}
              {...previewData(categories, k, d)} onSaved={() => {}} onCancel={() => {}} />
          ) : (
            <p className="text-sm text-slate-500">No questions in this category yet.</p>
          )}
        </div>
      </div>
    </div>
  )
}

/**
 * The cards and versions the form needs. The team's offered categories are
 * those an agent sees; the previewed one is added (with the version shown)
 * even when agents do not see it yet, so a draft or retired version opens too.
 */
export function previewData(categories: CategorySummary[], k: CategorySummary, d: QuestionSetDetail): { categories: TicketCategory[]; questionSets: Record<string, QuestionSet> } {
  const offered = categories.filter((c) => c.team === k.team && (c.id === k.id || (c.status === 'ACTIVE' && c.active_id)))
  const questionSets: Record<string, QuestionSet> = { [d.id]: d }
  const cards = offered.map((c): TicketCategory => {
    // Other categories' versions are not loaded: a placeholder id keeps the
    // card offered; picking it opens that category instead.
    const setId = c.id === k.id ? d.id : (c.active_id as number)
    if (!questionSets[setId]) questionSets[setId] = { ...d, id: setId, category_id: c.id, category_name: c.name, questions: [] }
    return { ...c, active_question_set_id: setId, selectable: true }
  })
  return { categories: cards, questionSets }
}
