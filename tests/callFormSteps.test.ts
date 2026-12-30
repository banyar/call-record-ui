import { describe, expect, it } from 'vitest'
import { stepOfErrors } from '../src/widget/CallForm'

describe('stepOfErrors', () => {
  it('is null without errors', () => {
    expect(stepOfErrors({})).toBeNull()
  })
  it('goes to the call details for an envelope field', () => {
    expect(stepOfErrors({ call_started_at: 'Enter the call time.' })).toBe(1)
    expect(stepOfErrors({ q_1: 'Required', category_id: 'Choose a category.' })).toBe(1)
  })
  it('goes to the questions for an answer', () => {
    expect(stepOfErrors({ q_1: 'Required' })).toBe(2)
  })
})
