import { describe, expect, it } from 'vitest'
import type { CategorySummary } from '../src/api/types'
import { filterCategories } from '../src/admin/categoryFilter'

const cat = (id: number, name: string, over: Partial<CategorySummary> = {}): CategorySummary => ({
  id, team: 'CS', code: name.toLowerCase().split(' ')[0], name, description: '', display_order: id, status: 'ACTIVE',
  created_by: 'a', created_at: '', updated_by: null, updated_at: null, active_id: null, draft_id: null, versions: [], ...over,
})

const cats = [
  cat(1, 'Connection Complain / လိုင်းချိတ်ဆက်မှု တိုင်ကြားချက်', { description: 'No internet, slow' }),
  cat(2, 'Technical / နည်းပညာပိုင်းဆိုင်ရာ'),
  cat(3, 'Billing', { status: 'RETIRED' }),
]
const ids = (xs: CategorySummary[]) => xs.map((c) => c.id)

describe('filterCategories', () => {
  it('shows everything with no search and retired shown', () => {
    expect(ids(filterCategories(cats, '', false))).toEqual([1, 2, 3])
  })
  it('hides retired ones', () => {
    expect(ids(filterCategories(cats, '', true))).toEqual([1, 2])
  })
  it('searches name, description and code in any case, English or Myanmar', () => {
    expect(ids(filterCategories(cats, '  TECH ', false))).toEqual([2])
    expect(ids(filterCategories(cats, 'နည်းပညာ', false))).toEqual([2])
    expect(ids(filterCategories(cats, 'slow', false))).toEqual([1])
    expect(ids(filterCategories(cats, 'billing', true))).toEqual([])
  })
  it('keeps the open category', () => {
    expect(ids(filterCategories(cats, 'tech', true, 3))).toEqual([2, 3])
  })
})
