import type { AnswerValue, Answers, Question, QuestionSet, ShowWhen, Team, TeamInfo, TicketCategory } from '../api/types'

// Form rules shared by the widget and the admin preview. They mirror the
// service's checks (services/call_record_form.go) so the agent sees the same
// messages before saving; the service still checks everything.

export const MSG_VALIDATION = 'Complete the highlighted fields to save this call.'

const DEFAULT_MAX = { TEXT: 255, LONG_TEXT: 4000 } as const

/** Myanmar has no daylight saving: Yangon is always UTC+06:30. */
const YANGON_OFFSET_MIN = 6 * 60 + 30

/** RFC 3339 instant -> value for <input type="datetime-local"> in Yangon time. */
export function toYangonInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  return new Date(t.getTime() + YANGON_OFFSET_MIN * 60_000).toISOString().slice(0, 16)
}

/** <input type="datetime-local"> value in Yangon time -> RFC 3339 with offset. */
export function fromYangonInput(local: string): string {
  return local ? `${local}:00+06:30` : ''
}

/** "2026-12-15 09:00" in Yangon time. */
export function showYangon(iso: string | null | undefined): string {
  return toYangonInput(iso).replace('T', ' ')
}

export function nowYangonInput(): string {
  return toYangonInput(new Date().toISOString())
}

/** Live questions of a version, in display order. */
export function liveQuestions(set: QuestionSet | undefined): Question[] {
  return (set?.questions ?? []).filter((q) => q.status === 'ACTIVE').sort((a, b) => a.display_order - b.display_order)
}

/** The categories a new call of this team can pick: selectable, with an ACTIVE version, in the API's order. */
export function offeredCategories(categories: TicketCategory[], sets: Record<string, QuestionSet>, team: Team): TicketCategory[] {
  return categories.filter((c) => c.selectable && c.team === team && c.active_question_set_id != null && !!sets[String(c.active_question_set_id)])
}

/** The ACTIVE version a new call of this category answers. */
export function activeSetOf(categories: TicketCategory[], sets: Record<string, QuestionSet>, categoryId: number): QuestionSet | undefined {
  const c = categories.find((x) => x.id === categoryId)
  return c?.active_question_set_id != null ? sets[String(c.active_question_set_id)] : undefined
}

export function isEmpty(v: AnswerValue | undefined): boolean {
  return v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)
}

function rangeMessage(min?: number, max?: number): string {
  if (min !== undefined && max !== undefined) return `Enter a number between ${min} and ${max}.`
  if (min !== undefined) return `Enter a number of at least ${min}.`
  return `Enter a number of at most ${max}.`
}

/** Checks one answer; '' when fine. keep: retired option codes a saved answer may keep. */
export function checkAnswer(q: Question, v: AnswerValue | undefined, keep: string[] = []): string {
  if (isEmpty(v) || (typeof v === 'string' && v.trim() === '')) return q.required ? 'This question is required.' : ''
  const r = q.validation ?? {}
  switch (q.value_type) {
    case 'TEXT':
    case 'LONG_TEXT': {
      const s = String(v).trim()
      const max = Math.min(r.max_length ?? DEFAULT_MAX[q.value_type], DEFAULT_MAX[q.value_type])
      const n = [...s].length
      if (n > max) return `Enter at most ${max} characters.`
      if (r.min_length !== undefined && n < r.min_length) return `Enter at least ${r.min_length} characters.`
      if (r.pattern) {
        try {
          if (!new RegExp(r.pattern).test(s)) return 'The answer is not in the expected format.'
        } catch {
          // A pattern the browser cannot compile is left to the service.
        }
      }
      return ''
    }
    case 'NUMBER': {
      const n = typeof v === 'number' ? v : Number(String(v).trim())
      if (!Number.isFinite(n)) return 'Enter a number.'
      if ((r.min !== undefined && n < r.min) || (r.max !== undefined && n > r.max)) return rangeMessage(r.min, r.max)
      return ''
    }
    case 'YES_NO':
      return typeof v === 'boolean' ? '' : 'Choose yes or no.'
    case 'DATETIME':
      return Number.isNaN(new Date(String(v)).getTime()) ? 'Enter a date and time.' : ''
    case 'SINGLE_SELECT':
    case 'MULTI_SELECT': {
      const live = new Set(q.options.filter((o) => o.status === 'ACTIVE' || keep.includes(o.code)).map((o) => o.code))
      const codes = Array.isArray(v) ? v : [String(v)]
      return codes.every((c) => live.has(c)) ? '' : 'Choose from the options.'
    }
  }
}

/** The value a show_when condition compares: an option code, or yes / no. */
export function conditionValue(v: AnswerValue | undefined): string {
  if (v === true) return 'yes'
  if (v === false) return 'no'
  return typeof v === 'string' ? v : ''
}

/** Whether the question is shown for these answers (show_when). */
export function isShown(q: Question, answers: Answers): boolean {
  return !q.show_when || q.show_when.in.includes(conditionValue(answers[q.show_when.question]))
}

/** The questions shown for these answers, in order. */
export function shownQuestions(questions: Question[], answers: Answers): Question[] {
  return questions.filter((q) => isShown(q, answers))
}

/** "Shown when Tag is No Internet Connection or Night Issue". */
export function conditionText(w: ShowWhen, questions: Question[]): string {
  const ctl = questions.find((x) => x.code === w.question)
  const label = (v: string) => (ctl?.value_type === 'YES_NO' ? (v === 'yes' ? 'Yes' : 'No') : ctl?.options.find((o) => o.code === v)?.label ?? v)
  return `Shown when ${ctl?.label ?? w.question} is ${w.in.map(label).join(' or ')}`
}

/** Checks every shown question; returns messages by question code. */
export function checkAnswers(questions: Question[], answers: Answers, saved: Answers = {}): Record<string, string> {
  const out: Record<string, string> = {}
  for (const q of shownQuestions(questions, answers)) {
    const prev = saved[q.code]
    const keep = Array.isArray(prev) ? prev : typeof prev === 'string' ? [prev] : []
    const msg = checkAnswer(q, answers[q.code], keep)
    if (msg) out[q.code] = msg
  }
  return out
}

/** The answers to send: hidden questions and blanks dropped, numbers as numbers, text trimmed. */
export function cleanAnswers(questions: Question[], answers: Answers): Answers {
  const out: Answers = {}
  for (const q of shownQuestions(questions, answers)) {
    const v = answers[q.code]
    if (isEmpty(v) || (typeof v === 'string' && v.trim() === '')) continue
    if (q.value_type === 'NUMBER') out[q.code] = typeof v === 'number' ? v : Number(String(v).trim())
    else if (typeof v === 'string') out[q.code] = v.trim()
    else out[q.code] = v
  }
  return out
}

/** An answer as the agent reads it (labels, Yes/No, Yangon time). */
export function answerText(q: Question, v: AnswerValue | undefined): string {
  if (isEmpty(v)) return ''
  const label = (code: string) => q.options.find((o) => o.code === code)?.label ?? code
  switch (q.value_type) {
    case 'SINGLE_SELECT':
      return label(String(v))
    case 'MULTI_SELECT':
      return (v as string[]).map(label).join(', ')
    case 'YES_NO':
      return v ? 'Yes' : 'No'
    case 'DATETIME':
      return showYangon(String(v))
    default:
      return String(v)
  }
}

// The configured teams come from the API (CALL_RECORD_TEAM_GROUPS and
// _LABELS); a page records them once loaded, before rendering with them.
let teamInfos: TeamInfo[] = []

export function setTeams(teams: TeamInfo[]) {
  teamInfos = teams
}

/** A team's display name; a team the API did not list shows its code with _ as a space. */
export function teamLabel(team: Team): string {
  return teamInfos.find((t) => t.team === team)?.label ?? team.replaceAll('_', ' ')
}

/** A team's position in the configured order (for badge colours); -1 when unknown. */
export function teamIndex(team: Team): number {
  return teamInfos.findIndex((t) => t.team === team)
}
