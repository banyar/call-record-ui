import { describe, expect, it } from 'vitest'
import type { QuestionSet } from '../src/api/types'
import { retiredSummary, versionHistory } from '../src/admin/versionHistory'

const v = (id: number, version_no: number | null, status: QuestionSet['status']): QuestionSet => ({
  id, category_id: 1, category_name: 'C', team: 'CS', version_no, status, based_on_spec_id: null,
  created_by: 'a', created_at: '', published_by: null, published_at: null, retired_at: null, change_note: null,
})
// v1..v12 retired, v13 active, a draft.
const all = [...Array.from({ length: 12 }, (_, i) => v(i + 1, i + 1, 'RETIRED')), v(13, 13, 'ACTIVE'), v(14, null, 'DRAFT')]
const nos = (xs: QuestionSet[]) => xs.map((x) => x.version_no ?? 'draft')

describe('versionHistory', () => {
  it('pins the draft and the active version, then the newest retired ones', () => {
    const { visible, hidden } = versionHistory(all, 3)
    expect(nos(visible)).toEqual(['draft', 13, 12, 11, 10])
    expect(hidden).toBe(9)
  })
  it('shows more when asked, and nothing hidden at the end', () => {
    expect(versionHistory(all, 10).hidden).toBe(2)
    expect(versionHistory(all, 20).hidden).toBe(0)
  })
  it('keeps the open version even when it is older', () => {
    const { visible, hidden } = versionHistory(all, 3, 2)
    expect(nos(visible)).toEqual(['draft', 13, 12, 11, 10, 2])
    expect(hidden).toBe(8)
  })
})

describe('retiredSummary', () => {
  it('counts the retired versions and gives their range', () => {
    expect(retiredSummary(all)).toEqual({ count: 12, range: 'v1 – v12' })
    expect(retiredSummary([v(1, 1, 'RETIRED'), v(2, 2, 'ACTIVE')])).toEqual({ count: 1, range: 'v1' })
    expect(retiredSummary([v(2, 2, 'ACTIVE')])).toEqual({ count: 0, range: '' })
  })
})
