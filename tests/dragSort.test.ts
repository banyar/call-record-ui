import { describe, expect, it } from 'vitest'
import { moveItem } from '../src/shared/dragSort'

describe('moveItem', () => {
  const l = ['a', 'b', 'c', 'd']
  it('moves an item down, the ones between shift up', () => expect(moveItem(l, 0, 2)).toEqual(['b', 'c', 'a', 'd']))
  it('moves an item up, the ones between shift down', () => expect(moveItem(l, 3, 1)).toEqual(['a', 'd', 'b', 'c']))
  it('moves to the ends', () => {
    expect(moveItem(l, 1, 3)).toEqual(['a', 'c', 'd', 'b'])
    expect(moveItem(l, 2, 0)).toEqual(['c', 'a', 'b', 'd'])
  })
  it('keeps the list as is for the same place or a bad index, and never changes the input', () => {
    expect(moveItem(l, 2, 2)).toEqual(l)
    expect(moveItem(l, -1, 2)).toEqual(l)
    expect(moveItem(l, 1, 9)).toEqual(l)
    expect(l).toEqual(['a', 'b', 'c', 'd'])
  })
})
