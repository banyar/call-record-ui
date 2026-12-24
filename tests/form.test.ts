import { describe, expect, it } from 'vitest'
import type { Question, QuestionSet, TicketCategory } from '../src/api/types'
import {
  answerText, checkAnswer, checkAnswers, activeSetOf, cleanAnswers, conditionText, isShown, shownQuestions, fromYangonInput, liveQuestions, offeredCategories, setTeams, showYangon, teamIndex, teamLabel, toYangonInput,
} from '../src/shared/form'

const q = (over: Partial<Question>): Question => ({
  id: 1, code: 'q', label: 'Q', help_text: '', value_type: 'TEXT', options: [], required: false,
  display_order: 1, show_in_list: false, validation: {}, show_when: null, status: 'ACTIVE', ...over,
})
const set = (over: Partial<QuestionSet>): QuestionSet => ({
  id: 1, category_id: 1, category_name: 'Fiber down', team: 'CS', version_no: 1, status: 'ACTIVE', based_on_spec_id: null,
  created_by: 'a', created_at: '', published_by: null, published_at: null, retired_at: null, change_note: null, ...over,
})
const select = q({
  code: 'lights', value_type: 'MULTI_SELECT',
  options: [{ code: 'green', label: 'Green', status: 'ACTIVE' }, { code: 'red', label: 'Red', status: 'RETIRED' }],
})

describe('Yangon time', () => {
  it('round-trips a UTC instant through the datetime-local value', () => {
    expect(toYangonInput('2026-12-15T02:30:00Z')).toBe('2026-12-15T09:00')
    expect(fromYangonInput('2026-12-15T09:00')).toBe('2026-12-15T09:00:00+06:30')
    expect(new Date(fromYangonInput('2026-12-15T09:00')).toISOString()).toBe('2026-12-15T02:30:00.000Z')
    expect(showYangon('2026-12-15T02:30:00Z')).toBe('2026-12-15 09:00')
    expect(toYangonInput(null)).toBe('')
  })
})

describe('checkAnswer', () => {
  it('requires a required answer, and ignores a blank optional one', () => {
    expect(checkAnswer(q({ required: true }), '  ')).toBe('This question is required.')
    expect(checkAnswer(q({}), '')).toBe('')
  })
  it('checks text length (counting characters, not bytes) and pattern', () => {
    const t = q({ validation: { min_length: 2, max_length: 3, pattern: '^[a-zမ]+$' } })
    expect(checkAnswer(t, 'a')).toBe('Enter at least 2 characters.')
    expect(checkAnswer(t, 'abcd')).toBe('Enter at most 3 characters.')
    expect(checkAnswer(t, 'မမ')).toBe('')
    expect(checkAnswer(t, 'A1')).toBe('The answer is not in the expected format.')
  })
  it('caps a text rule at the type limit', () => {
    expect(checkAnswer(q({ validation: { max_length: 9999 } }), 'x'.repeat(256))).toBe('Enter at most 255 characters.')
  })
  it('checks numbers and their range', () => {
    const n = q({ value_type: 'NUMBER', validation: { min: 0, max: 5 } })
    expect(checkAnswer(n, 'abc')).toBe('Enter a number.')
    expect(checkAnswer(n, '6')).toBe('Enter a number between 0 and 5.')
    expect(checkAnswer(n, 2.5)).toBe('')
    expect(checkAnswer(q({ value_type: 'NUMBER', validation: { min: 1 } }), 0)).toBe('Enter a number of at least 1.')
  })
  it('lets a saved answer keep a retired option, but not a new one', () => {
    expect(checkAnswer(select, ['green'])).toBe('')
    expect(checkAnswer(select, ['red'])).toBe('Choose from the options.')
    expect(checkAnswer(select, ['red'], ['red'])).toBe('')
  })
  it('checks yes/no and date-time', () => {
    expect(checkAnswer(q({ value_type: 'YES_NO' }), false)).toBe('')
    expect(checkAnswer(q({ value_type: 'YES_NO' }), 'no')).toBe('Choose yes or no.')
    expect(checkAnswer(q({ value_type: 'DATETIME' }), 'nope')).toBe('Enter a date and time.')
  })
})

describe('checkAnswers and cleanAnswers', () => {
  it('uses the saved answer for retired options', () => {
    expect(checkAnswers([select], { lights: ['red'] }, { lights: ['red'] })).toEqual({})
    expect(checkAnswers([select], { lights: ['red'] })).toEqual({ lights: 'Choose from the options.' })
  })
  it('drops blanks, trims text and sends numbers as numbers', () => {
    const qs = [q({ code: 'a' }), q({ code: 'n', value_type: 'NUMBER' }), q({ code: 'b' }), q({ code: 'y', value_type: 'YES_NO' })]
    expect(cleanAnswers(qs, { a: ' hi ', n: ' 2 ', b: '', y: false })).toEqual({ a: 'hi', n: 2, y: false })
  })
})

describe('question sets', () => {
  it('lists live questions in display order', () => {
    const s = set({ questions: [q({ code: 'b', display_order: 2 }), q({ code: 'x', status: 'RETIRED' }), q({ code: 'a', display_order: 1 })] })
    expect(liveQuestions(s).map((x) => x.code)).toEqual(['a', 'b'])
  })
  it('offers the team\'s selectable categories and opens their ACTIVE version', () => {
    const cat = (over: Partial<TicketCategory>): TicketCategory => ({
      id: 1, team: 'CS', code: 'c', name: 'C', description: '', display_order: 10, status: 'ACTIVE', created_by: 'a', created_at: '',
      updated_by: null, updated_at: null, active_question_set_id: 1, selectable: true, ...over,
    })
    const cats = [
      cat({ id: 1, active_question_set_id: 3 }),
      cat({ id: 2, selectable: false, active_question_set_id: 4 }), // a saved call's retired category
      cat({ id: 3, team: 'NOC_L2', active_question_set_id: 5 }),
      cat({ id: 4, active_question_set_id: null, selectable: false }),
    ]
    const sets = { '3': set({ id: 3 }), '4': set({ id: 4, category_id: 2 }), '5': set({ id: 5, team: 'NOC_L2', category_id: 3 }) }
    expect(offeredCategories(cats, sets, 'CS').map((c) => c.id)).toEqual([1])
    expect(offeredCategories(cats, sets, 'NOC_L2').map((c) => c.id)).toEqual([3])
    expect(activeSetOf(cats, sets, 1)?.id).toBe(3)
    expect(activeSetOf(cats, sets, 4)).toBeUndefined()
  })
})

describe('answerText', () => {
  it('shows labels, yes/no and Yangon time', () => {
    expect(answerText(select, ['green', 'red'])).toBe('Green, Red')
    expect(answerText(q({ value_type: 'YES_NO' }), false)).toBe('No')
    expect(answerText(q({ value_type: 'DATETIME' }), '2026-12-15T02:30:00Z')).toBe('2026-12-15 09:00')
    expect(answerText(q({}), null)).toBe('')
  })
})

describe('teams', () => {
  it('labels teams from the API, falling back to the code', () => {
    setTeams([{ team: 'CS', label: 'CS' }, { team: 'BILLING', label: 'Billing team' }])
    expect(teamLabel('BILLING')).toBe('Billing team')
    expect(teamLabel('NOC_L2')).toBe('NOC L2')
    expect(teamIndex('BILLING')).toBe(1)
    expect(teamIndex('NOC_L2')).toBe(-1)
    setTeams([])
  })
})

describe('show_when', () => {
  const tag = q({ code: 'tag', value_type: 'SINGLE_SELECT', required: true, label: 'Tag',
    options: [{ code: 'no_internet', label: 'No Internet', status: 'ACTIVE' }, { code: 'slow', label: 'Slow', status: 'ACTIVE' }] })
  const los = q({ code: 'los', label: 'LOS', required: true, show_when: { question: 'tag', in: ['no_internet'] } })
  const cb = q({ code: 'cb', value_type: 'YES_NO', label: 'Callback' })
  const when = q({ code: 'when', required: true, show_when: { question: 'cb', in: ['yes'] } })
  const qs = [tag, los, cb, when]

  it('shows a question only for the listed answers', () => {
    expect(isShown(los, {})).toBe(false)
    expect(isShown(los, { tag: 'slow' })).toBe(false)
    expect(isShown(los, { tag: 'no_internet' })).toBe(true)
    expect(isShown(when, { cb: true })).toBe(true)
    expect(isShown(when, { cb: false })).toBe(false)
    expect(shownQuestions(qs, { tag: 'slow' }).map((x) => x.code)).toEqual(['tag', 'cb'])
  })
  it('does not require or send hidden questions', () => {
    expect(checkAnswers(qs, { tag: 'slow' })).toEqual({})
    expect(checkAnswers(qs, { tag: 'no_internet', cb: true })).toEqual({ los: 'This question is required.', when: 'This question is required.' })
    expect(cleanAnswers(qs, { tag: 'slow', los: 'red' })).toEqual({ tag: 'slow' })
  })
  it('reads the condition with labels', () => {
    expect(conditionText({ question: 'tag', in: ['no_internet', 'slow'] }, qs)).toBe('Shown when Tag is No Internet or Slow')
    expect(conditionText({ question: 'cb', in: ['yes'] }, qs)).toBe('Shown when Callback is Yes')
  })
})

