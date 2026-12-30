import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Question, QuestionSet, TicketCategory } from '../src/api/types'

const create = vi.fn()
vi.mock('../src/api/client', async (orig) => ({
  ...(await orig<typeof import('../src/api/client')>()),
  widgetApi: { create: (...a: unknown[]) => create(...a), update: vi.fn() },
}))
const { CallForm } = await import('../src/widget/CallForm')

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const q = (id: number, code: string, label: string, extra: Partial<Question> = {}): Question => ({
  id, code, label, help_text: '', value_type: 'TEXT', options: [], required: true, display_order: id,
  show_in_list: false, validation: {}, show_when: null, status: 'ACTIVE', ...extra,
})
const set: QuestionSet = {
  id: 3, category_id: 1, category_name: 'Internet', team: 'CS', version_no: 2, status: 'ACTIVE', based_on_spec_id: 2,
  created_by: 'a', created_at: '', published_by: 'a', published_at: '', retired_at: null, change_note: null,
  questions: [q(1, 'issue', 'Issue')],
}
const cats = [{ id: 1, team: 'CS', name: 'Internet', description: '', code: 'internet', status: 'ACTIVE', display_order: 1, active_question_set_id: 3, selectable: true }] as unknown as TicketCategory[]

let root: Root
let el: HTMLDivElement
const $ = (s: string) => el.querySelector(s) as HTMLElement
const text = () => el.textContent ?? ''
const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(label)) as HTMLButtonElement
const click = (b: HTMLElement) => act(() => { b.click() })
const type = (input: HTMLInputElement | HTMLSelectElement, v: string) => act(() => {
  const proto = input instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(input, v)
  input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
})

beforeEach(() => {
  el = document.createElement('div')
  document.body.appendChild(el)
  root = createRoot(el)
  act(() => root.render(
    <CallForm ticketId={845120} viewer={{ user: 'agent.cs', name: 'CS Agent', teams: ['CS'], can_write: true }}
      categories={cats} questionSets={{ 3: set }} onSaved={() => {}} onCancel={() => {}} />,
  ))
})
afterEach(() => { act(() => root.unmount()); el.remove(); create.mockReset() })

describe('Add Call Record steps', () => {
  it('goes details → questions → review → save, checking each step', async () => {
    expect($('[aria-current=step]').textContent).toContain('Call details')
    await click(button('Next'))
    expect(text()).toContain('Choose a category.')
    expect($('[aria-current=step]').textContent).toContain('Call details')

    await click($('#f_direction_INBOUND'))
    await click($('#f_category_1'))
    expect(text()).toContain('Internet')
    await click(button('Next'))
    expect($('[aria-current=step]').textContent).toContain('Questions')
    expect($('#f_category_1')).toBeNull()

    await click(button('Next'))
    expect($('[aria-current=step]').textContent).toContain('Questions')
    await type(el.querySelector('input[type=text]') as HTMLInputElement, 'Red LOS light')
    await click(button('Next'))
    expect($('[aria-current=step]').textContent).toContain('Review')
    expect(text()).toContain('Red LOS light')
    expect(text()).toContain('question set v2')

    await click(button('← Back'))
    expect($('[aria-current=step]').textContent).toContain('Questions')
    await click(button('Next'))

    create.mockResolvedValue({ id: 9 })
    await act(async () => { button('Save Call Record').click() })
    expect(create).toHaveBeenCalledTimes(1)
    expect(create.mock.calls[0][1]).toMatchObject({ direction: 'INBOUND', category_id: 1, question_set_id: 3, answers: { issue: 'Red LOS light' } })
  })

  it('keeps the one-page form for a team without steps', async () => {
    const noc = { ...set, team: 'NOC_L2' }
    const nocCats = cats.map((c) => ({ ...c, team: 'NOC_L2' })) as TicketCategory[]
    act(() => root.render(
      <CallForm key="noc" ticketId={845120} viewer={{ user: 'agent.noc', name: 'NOC Agent', teams: ['NOC_L2'], can_write: true }}
        categories={nocCats} questionSets={{ 3: noc }} onSaved={() => {}} onCancel={() => {}} />,
    ))
    expect($('[aria-current=step]')).toBeNull()
    expect(button('Next')).toBeUndefined()
    await click($('#f_category_1'))
    expect(el.querySelector('input[type=text]:not(#f_ext)')).not.toBeNull()
    expect(button('Save Call Record')).toBeDefined()
  })

  it('previews without saving and opens another category instead of switching', async () => {
    const other = vi.fn()
    const two = [...cats, { ...cats[0], id: 2, name: 'Sales', active_question_set_id: 4 }] as TicketCategory[]
    act(() => root.render(
      <CallForm key="pv" preview initialCategoryId={1} onPickOther={other} ticketId={0}
        viewer={{ user: 'preview', name: 'Agent (preview)', teams: ['CS'], can_write: true }}
        categories={two} questionSets={{ 3: set, 4: { ...set, id: 4, category_id: 2, questions: [] } }} onSaved={() => {}} onCancel={() => {}} />,
    ))
    expect(($('#f_category_1') as HTMLInputElement).checked).toBe(true)
    expect(button('Cancel')).toBeUndefined()
    await click($('#f_category_2'))
    expect(other).toHaveBeenCalledWith(2)
    expect(($('#f_category_1') as HTMLInputElement).checked).toBe(true)

    await click(button('Next'))
    await type(el.querySelector('input[type=text]') as HTMLInputElement, 'x')
    await click(button('Next'))
    await act(async () => { button('Save Call Record').click() })
    expect(create).not.toHaveBeenCalled()
    expect(text()).toContain('Nothing is saved in preview')
  })
})
