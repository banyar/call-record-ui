// Bodies of the Call Record Service API (rt-external-api,
// docs/api/call-record-api-contract.md).

/** A team code from CALL_RECORD_TEAM_GROUPS (CS, NOC_L2, ...). */
export type Team = string

/** A configured team and its display name. */
export interface TeamInfo {
  team: Team
  label: string
}
export type Direction = 'INBOUND' | 'OUTBOUND'
export type SpecStatus = 'DRAFT' | 'ACTIVE' | 'RETIRED'
export type ItemStatus = 'ACTIVE' | 'RETIRED'
export type ValueType = 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'YES_NO' | 'DATETIME' | 'SINGLE_SELECT' | 'MULTI_SELECT'

export const VALUE_TYPES: ValueType[] = ['TEXT', 'LONG_TEXT', 'NUMBER', 'YES_NO', 'DATETIME', 'SINGLE_SELECT', 'MULTI_SELECT']
export const isSelect = (t: ValueType) => t === 'SINGLE_SELECT' || t === 'MULTI_SELECT'

export interface QuestionOption {
  code: string
  label: string
  status: ItemStatus
}

export interface Rules {
  min_length?: number
  max_length?: number
  pattern?: string
  min?: number
  max?: number
}

export interface Question {
  id: number
  code: string
  label: string
  help_text: string
  value_type: ValueType
  options: QuestionOption[]
  required: boolean
  display_order: number
  show_in_list: boolean
  validation: Rules
  show_when: ShowWhen | null
  status: ItemStatus
}

/**
 * Shows a question only when an earlier SINGLE_SELECT or YES_NO question has
 * one of the values (option codes, or yes / no). A hidden question is not
 * required and its answer is not sent.
 */
export interface ShowWhen {
  question: string
  in: string[]
}

/** A category of calls under a team; a RETIRED one is not offered on new calls. */
export interface Category {
  id: number
  team: Team
  code: string
  name: string
  description: string
  display_order: number
  status: ItemStatus
  created_by: string
  created_at: string
  updated_by: string | null
  updated_at: string | null
}

/** One version of a category's question set. */
export interface QuestionSet {
  id: number
  category_id: number
  category_name: string
  team: Team
  version_no: number | null
  status: SpecStatus
  based_on_spec_id: number | null
  created_by: string
  created_at: string
  published_by: string | null
  published_at: string | null
  retired_at: string | null
  change_note: string | null
  questions?: Question[]
}

export interface QuestionSetDetail extends QuestionSet {
  questions: Question[]
  published_codes: string[]
}

export type AnswerValue = string | number | boolean | string[] | null
export type Answers = Record<string, AnswerValue>

export interface CallRecord {
  id: number
  call_ref: string
  ticket_id: number
  direction: Direction
  team: Team
  category_id: number
  category_name: string
  agent_rt_user: string
  agent_display_name: string
  call_started_at: string
  external_call_id: string | null
  question_set_id: number
  row_version: number
  rt_comment_status: 'PENDING' | 'SENT'
  rt_transaction_id: number | null
  created_by: string
  created_at: string
  updated_by: string | null
  updated_at: string
  answers: Answers
}

export interface Viewer {
  user: string
  name: string
  teams: Team[]
  can_write: boolean
}

export interface TicketCallRecords {
  ticket_id: number
  viewer: Viewer
  /** Every configured team, in list order, with its display name. */
  teams: TeamInfo[]
  records: CallRecord[]
  /** The viewer's team's offered categories (selectable) and the categories of the records. */
  categories: TicketCategory[]
  question_sets: Record<string, QuestionSet>
}

export interface TicketCategory extends Category {
  active_question_set_id: number | null
  /** Offered on a new call: the viewer's team, ACTIVE, with an ACTIVE version. */
  selectable: boolean
}

export interface CallRecordInput {
  direction: Direction
  team: Team
  category_id: number
  agent_rt_user: string
  agent_display_name: string
  call_started_at: string
  external_call_id: string
  question_set_id: number
  row_version?: number
  answers: Answers
}

/** A category in the admin list, with every version, newest first. */
export interface CategorySummary extends Category {
  active_id: number | null
  draft_id: number | null
  versions: QuestionSet[]
}

export interface CategoryInput {
  team?: string
  name: string
  description: string
}

export interface QuestionInput {
  code: string
  label: string
  help_text: string
  value_type: ValueType
  options: QuestionOption[]
  required: boolean
  show_in_list: boolean
  validation: Rules
  show_when: ShowWhen | null
  status: ItemStatus
}

export interface AuditEntry {
  id: number
  occurred_at: string
  actor: string | null
  action: string
  outcome: 'SUCCESS' | 'DENIED' | 'FAILED'
  reason: string | null
  ticket_id: number | null
  call_record_id: number | null
  category_id: number | null
  question_set_id: number | null
  changes?: unknown
}

/** The error body of every route. */
export interface ApiErrorBody {
  status: number
  code: string
  message: string
  fields?: Record<string, string>
}
