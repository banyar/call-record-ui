// Codes are the stable names the service stores answers under (they link a
// question across versions and become report columns). Admins do not have
// to type them: the editor makes one from the label.
//
//   English label  "Call Outcome"         -> call_outcome
//   Myanmar label  "ONU မီး ဘာအရောင်လဲ"     -> q_1 (q_2, … the first unused)
//   option         "Resolved over phone"  -> resolved_over_phone
//   option         "အစိမ်း"                -> opt_1
//
// Service rules: question ^[a-z][a-z0-9_]{0,63}$, option ^[a-z0-9][a-z0-9_]{0,63}$.

const MAX = 64

/** "Call Outcome" -> "call_outcome"; '' when the label is not plain ASCII. */
export function slugCode(label: string): string {
  const s = label.trim()
  if (s === '' || /[^\x20-\x7E]/.test(s)) return ''
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, MAX).replace(/_+$/, '')
}

function unique(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base
  for (let n = 2; ; n++) {
    const tail = `_${n}`
    const c = base.slice(0, MAX - tail.length).replace(/_+$/, '') + tail
    if (!taken.has(c)) return c
  }
}

function numbered(prefix: string, taken: Set<string>): string {
  for (let n = 1; ; n++) if (!taken.has(`${prefix}${n}`)) return `${prefix}${n}`
}

/** A question code for this label, not in taken. */
export function questionCode(label: string, taken: Iterable<string>): string {
  const t = new Set(taken)
  const s = slugCode(label)
  return /^[a-z]/.test(s) ? unique(s, t) : numbered('q_', t)
}

/** An option code for this label, not in taken. */
export function optionCode(label: string, taken: Iterable<string>): string {
  const t = new Set(taken)
  const s = slugCode(label)
  return s ? unique(s, t) : numbered('opt_', t)
}

/**
 * Codes for options left without one, in order, unique within the question.
 * Options that already have a code keep it.
 */
export function fillOptionCodes<T extends { code: string; label: string }>(options: T[]): T[] {
  const taken = new Set(options.map((o) => o.code.trim()).filter(Boolean))
  return options.map((o) => {
    if (o.code.trim()) return { ...o, code: o.code.trim() }
    const code = optionCode(o.label, taken)
    taken.add(code)
    return { ...o, code }
  })
}
