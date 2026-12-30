import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { VALUE_TYPES } from '../src/api/types'
import { TYPE_GROUPS, TypePicker } from '../src/admin/TypePicker'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

function mount(disabled = false) {
  const el = document.createElement('div')
  const root = createRoot(el)
  const onChange = vi.fn()
  act(() => root.render(<TypePicker value="SINGLE_SELECT" disabled={disabled} onChange={onChange} />))
  return { el, onChange, done: () => act(() => root.unmount()) }
}

describe('TypePicker', () => {
  it('offers each of the seven types once', () => {
    expect(TYPE_GROUPS.flatMap((g) => g.types).sort()).toEqual([...VALUE_TYPES].sort())
    const { el, done } = mount()
    expect(el.querySelectorAll('input[type=radio]')).toHaveLength(7)
    expect((el.querySelector('#qe_type_SINGLE_SELECT') as HTMLInputElement).checked).toBe(true)
    expect(el.textContent).toContain('Choose one')
    done()
  })
  it('picks a type', () => {
    const { el, onChange, done } = mount()
    act(() => (el.querySelector('#qe_type_NUMBER') as HTMLInputElement).click())
    expect(onChange).toHaveBeenCalledWith('NUMBER')
    done()
  })
  it('is fixed for a published question', () => {
    const { el, onChange, done } = mount(true)
    act(() => (el.querySelector('#qe_type_NUMBER') as HTMLInputElement).click())
    expect(onChange).not.toHaveBeenCalled()
    expect(el.textContent).toContain('🔒')
    done()
  })
})
