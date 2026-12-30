import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import type { Question } from '../src/api/types'
import { MAX_OPTION_CARDS, QuestionField } from '../src/shared/QuestionField'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const opts = (n: number) => Array.from({ length: n }, (_, i) => ({ code: `o${i}`, label: `Option ${i}`, status: 'ACTIVE' as const }))
const q = (n: number, required = false): Question => ({
  id: 1, code: 'tag', label: 'Tag', help_text: '', value_type: 'SINGLE_SELECT', options: opts(n), required, display_order: 1,
  show_in_list: false, validation: {}, show_when: null, status: 'ACTIVE',
})
function mount(question: Question, value: string | null, onChange = vi.fn()) {
  const el = document.createElement('div')
  const root = createRoot(el)
  act(() => root.render(<QuestionField question={question} value={value} onChange={onChange} />))
  return { el, onChange, done: () => act(() => root.unmount()) }
}

describe('single select question', () => {
  it('shows option cards up to the limit', () => {
    const { el, onChange, done } = mount(q(3), null)
    expect(el.querySelector('select')).toBeNull()
    expect(el.querySelectorAll('input[type=radio]')).toHaveLength(3)
    act(() => (el.querySelectorAll('input[type=radio]')[1] as HTMLInputElement).click())
    expect(onChange).toHaveBeenCalledWith('o1')
    done()
  })
  it('keeps a dropdown for a long list', () => {
    const { el, done } = mount(q(MAX_OPTION_CARDS + 1), null)
    expect(el.querySelector('select')).not.toBeNull()
    done()
  })
  it('clears an optional answer when its card is clicked again, not a required one', () => {
    const a = mount(q(3), 'o1')
    act(() => (a.el.querySelectorAll('input[type=radio]')[1] as HTMLInputElement).click())
    expect(a.onChange).toHaveBeenCalledWith(null)
    a.done()
    const b = mount(q(3, true), 'o1')
    act(() => (b.el.querySelectorAll('input[type=radio]')[1] as HTMLInputElement).click())
    expect(b.onChange).not.toHaveBeenCalledWith(null)
    b.done()
  })
})
