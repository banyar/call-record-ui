import { describe, expect, it } from 'vitest'
import { fillOptionCodes, optionCode, questionCode, slugCode } from '../src/shared/codes'

const QUESTION = /^[a-z][a-z0-9_]{0,63}$/
const OPTION = /^[a-z0-9][a-z0-9_]{0,63}$/

describe('slugCode', () => {
  it('makes a code from an English label', () => {
    expect(slugCode('Call Outcome')).toBe('call_outcome')
    expect(slugCode('  How many hours is the service down? ')).toBe('how_many_hours_is_the_service_down')
    expect(slugCode('ONU / Router LED')).toBe('onu_router_led')
  })
  it('gives nothing for a Myanmar or mixed label', () => {
    expect(slugCode('ONU မီး ဘာအရောင်လဲ')).toBe('')
    expect(slugCode('အစိမ်း')).toBe('')
    expect(slugCode('???')).toBe('')
  })
  it('keeps to 64 characters with no trailing _', () => {
    const c = slugCode('a '.repeat(40))
    expect(c.length).toBeLessThanOrEqual(64)
    expect(c.endsWith('_')).toBe(false)
  })
})

describe('questionCode', () => {
  it('uses the label, made unique', () => {
    expect(questionCode('Call Outcome', [])).toBe('call_outcome')
    expect(questionCode('Call Outcome', ['call_outcome'])).toBe('call_outcome_2')
    expect(questionCode('Call Outcome', ['call_outcome', 'call_outcome_2'])).toBe('call_outcome_3')
  })
  it('numbers a Myanmar label, skipping codes in use', () => {
    expect(questionCode('ONU မီး ဘာအရောင်လဲ', [])).toBe('q_1')
    expect(questionCode('ONU မီး ဘာအရောင်လဲ', ['q_1', 'q_3'])).toBe('q_2')
  })
  it('never starts with a digit', () => {
    expect(questionCode('5G signal', [])).toBe('q_1')
    expect(questionCode('', [])).toBe('q_1')
  })
  it('always passes the service rule', () => {
    for (const l of ['Call Outcome', 'ONU မီး', '5G', 'x'.repeat(100), 'a!b@c']) expect(questionCode(l, [])).toMatch(QUESTION)
  })
})

describe('option codes', () => {
  it('uses the label, or opt_N for a Myanmar label', () => {
    expect(optionCode('Resolved over phone', [])).toBe('resolved_over_phone')
    expect(optionCode('5 GHz', [])).toBe('5_ghz')
    expect(optionCode('အစိမ်း', ['opt_1'])).toBe('opt_2')
  })
  it('fills only the options without a code, unique within the question', () => {
    const out = fillOptionCodes([
      { code: 'green_solid', label: 'Green' },
      { code: '', label: 'အနီ' },
      { code: '', label: 'မီးမလင်း' },
      { code: '', label: 'Green Solid' },
    ])
    expect(out.map((o) => o.code)).toEqual(['green_solid', 'opt_1', 'opt_2', 'green_solid_2'])
    for (const o of out) expect(o.code).toMatch(OPTION)
  })
})
