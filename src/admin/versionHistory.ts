import type { QuestionSet } from '../api/types'

/** How many retired versions the history shows before "Show older versions". */
export const RETIRED_PAGE = 10

const rank = { DRAFT: 0, ACTIVE: 1, RETIRED: 2 } as const

/**
 * The version history as the admin list shows it: the draft and the ACTIVE
 * version first, then retired ones newest first, at most shownRetired of
 * them. keepId (the open version) always stays. hidden counts the rest.
 */
export function versionHistory(versions: QuestionSet[], shownRetired: number, keepId?: number | null): { visible: QuestionSet[]; hidden: number } {
  const sorted = [...versions].sort((a, b) => rank[a.status] - rank[b.status] || (b.version_no ?? 0) - (a.version_no ?? 0) || b.id - a.id)
  let retired = 0
  const visible = sorted.filter((v) => {
    if (v.status !== 'RETIRED') return true
    retired++
    return retired <= shownRetired || v.id === keepId
  })
  return { visible, hidden: sorted.length - visible.length }
}
