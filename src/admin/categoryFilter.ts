import type { CategorySummary } from '../api/types'

/** Lower-cased, spaces squeezed: "  Fiber   Down " -> "fiber down". */
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/**
 * The categories the admin list shows: those whose name, description or code
 * contain the search text (any case; English or Myanmar), without retired
 * ones when hideRetired is on. keepId (the open category) always stays.
 */
export function filterCategories(cats: CategorySummary[], query: string, hideRetired: boolean, keepId?: number | null): CategorySummary[] {
  const q = norm(query)
  return cats.filter((c) => {
    if (c.id === keepId) return true
    if (hideRetired && c.status === 'RETIRED') return false
    return q === '' || [c.name, c.description, c.code].some((s) => norm(s ?? '').includes(q))
  })
}
