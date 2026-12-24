import { getAssertion, refreshAssertion } from './assertion'
import type {
  ApiErrorBody, AuditEntry, CallRecord, CallRecordInput, CategoryInput, CategorySummary, QuestionInput, QuestionSet, TeamInfo,
  QuestionSetDetail, TicketCallRecords,
} from './types'

export const MSG_UNAVAILABLE = 'Call records are temporarily unavailable. The rest of the ticket is not affected.'

/** A refused or failed call, with the API's code, PRD message and field messages. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: Record<string, string>
  constructor(body: ApiErrorBody) {
    super(body.message)
    this.status = body.status
    this.code = body.code
    this.fields = body.fields ?? {}
  }
}

/** API base URL: ?api= on the page, else VITE_API_BASE, else this origin. */
function apiBase(): string {
  const fromPage = new URLSearchParams(window.location.search).get('api')
  return (fromPage ?? import.meta.env.VITE_API_BASE ?? '').replace(/\/$/, '') + '/api/v1/call-records'
}

async function request<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
  let res: Response
  try {
    res = await fetch(apiBase() + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-RT-Assertion': getAssertion() },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError({ status: 0, code: 'unavailable', message: MSG_UNAVAILABLE })
  }
  let json: unknown = null
  try {
    json = await res.json()
  } catch {
    // An empty or non-JSON body (proxy error page) is handled below.
  }
  if (res.ok) return (json as { data: T }).data
  if (res.status === 401 && !retried && (await refreshAssertion())) {
    return request<T>(method, path, body, true)
  }
  const err = json as ApiErrorBody | null
  if (err && typeof err.message === 'string' && typeof err.code === 'string') throw new ApiError({ ...err, status: res.status })
  throw new ApiError({ status: res.status, code: 'unavailable', message: MSG_UNAVAILABLE })
}

export const widgetApi = {
  list: (ticketId: number) => request<TicketCallRecords>('GET', `/tickets/${ticketId}/calls`),
  get: (id: number) => request<{ record: CallRecord; question_set: QuestionSet }>('GET', `/calls/${id}`),
  create: (ticketId: number, input: CallRecordInput) => request<CallRecord>('POST', `/tickets/${ticketId}/calls`, input),
  update: (id: number, input: CallRecordInput) => request<CallRecord>('PUT', `/calls/${id}`, input),
}

export const adminApi = {
  listTeams: () => request<TeamInfo[]>('GET', '/admin/teams'),
  listCategories: () => request<CategorySummary[]>('GET', '/admin/categories'),
  createCategory: (input: CategoryInput) => request<CategorySummary>('POST', '/admin/categories', input),
  updateCategory: (id: number, input: CategoryInput) => request<CategorySummary>('PATCH', `/admin/categories/${id}`, input),
  retireCategory: (id: number) => request<CategorySummary>('POST', `/admin/categories/${id}/retire`),
  restoreCategory: (id: number) => request<CategorySummary>('POST', `/admin/categories/${id}/restore`),
  /** Every category id of the team (retired ones too), in the new order; returns every category. */
  reorderCategories: (input: { team: string; ids: number[] }) => request<CategorySummary[]>('PUT', '/admin/categories/order', input),
  getVersion: (id: number) => request<QuestionSetDetail>('GET', `/admin/question-sets/${id}`),
  createDraft: (input: { based_on_spec_id?: number; category_id?: number }) =>
    request<QuestionSetDetail>('POST', '/admin/question-sets', input),
  updateDraft: (id: number, input: { change_note: string }) =>
    request<QuestionSetDetail>('PATCH', `/admin/question-sets/${id}`, input),
  discardDraft: (id: number) => request<null>('DELETE', `/admin/question-sets/${id}`),
  publish: (id: number) => request<QuestionSetDetail>('POST', `/admin/question-sets/${id}/publish`),
  reorder: (id: number, ids: number[]) => request<QuestionSetDetail>('PUT', `/admin/question-sets/${id}/order`, { ids }),
  addQuestion: (id: number, q: QuestionInput) => request<QuestionSetDetail>('POST', `/admin/question-sets/${id}/questions`, q),
  updateQuestion: (id: number, qid: number, q: QuestionInput) =>
    request<QuestionSetDetail>('PUT', `/admin/question-sets/${id}/questions/${qid}`, q),
  deleteQuestion: (id: number, qid: number) => request<QuestionSetDetail>('DELETE', `/admin/question-sets/${id}/questions/${qid}`),
  audit: (params: { ticket_id?: string; actor?: string; action?: string; before_id?: number; limit?: number }) => {
    const q = new URLSearchParams()
    Object.entries(params).forEach(([k, v]) => v !== undefined && v !== '' && q.set(k, String(v)))
    return request<AuditEntry[]>('GET', `/admin/audit?${q}`)
  },
}

// Re-exported for the pages.
export type { QuestionSet }
