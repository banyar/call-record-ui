// The RT-signed assertion every API call sends (X-RT-Assertion).
//
// Production: RT renders the page in an iframe as
//   widget.html?ticket=489210&rt_origin=https://rt.example#assertion=<signed>
// The fragment never reaches a server log. When the assertion expires the page
// asks the RT page for a new one:
//   page -> parent  {type: 'call-record:need-assertion'}         (to rt_origin)
//   parent -> page  {type: 'call-record:assertion', assertion}   (from rt_origin only)
// Development: the launcher (index.html) signs one with the callrecord-dev
// server's /dev/assertion and keeps the identity in sessionStorage so a new
// one can be signed the same way.

const DEV_KEY = 'call-record-dev-identity'

let current = ''

function readHash(): string {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const a = params.get('assertion') ?? ''
  if (a) {
    // Keep it out of the address bar, history and screenshots.
    history.replaceState(null, '', window.location.pathname + window.location.search)
  }
  return a
}

export function initAssertion(): string {
  current = readHash() || sessionStorage.getItem('call-record-assertion') || ''
  if (current) sessionStorage.setItem('call-record-assertion', current)
  return current
}

export function getAssertion(): string {
  return current
}

function setAssertion(a: string) {
  current = a
  sessionStorage.setItem('call-record-assertion', a)
}

/** The unverified payload, for display only (the API checks the signature). */
export function assertionPayload(a = current): { sub?: string; name?: string; groups?: string[]; ticket?: number; exp?: number } {
  try {
    const body = a.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      atob(body + '==='.slice((body.length + 3) % 4))
        .split('')
        .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
        .join(''),
    )
    return JSON.parse(json)
  } catch {
    return {}
  }
}

export interface DevIdentity {
  user: string
  name: string
  groups: string
  ticket: string
}

export function saveDevIdentity(id: DevIdentity) {
  sessionStorage.setItem(DEV_KEY, JSON.stringify(id))
}

export async function signDevAssertion(id: DevIdentity): Promise<string> {
  const q = new URLSearchParams({ user: id.user, name: id.name, groups: id.groups, ticket: id.ticket })
  const res = await fetch(`/dev/assertion?${q}`)
  if (!res.ok) throw new Error(`dev assertion: HTTP ${res.status}`)
  return (await res.json()).assertion as string
}

/** Gets a new assertion from RT (or the dev server); '' when none came. */
export async function refreshAssertion(timeoutMs = 5000): Promise<string> {
  const dev = sessionStorage.getItem(DEV_KEY)
  if (dev) {
    try {
      const a = await signDevAssertion(JSON.parse(dev))
      setAssertion(a)
      return a
    } catch {
      return ''
    }
  }
  const rtOrigin = new URLSearchParams(window.location.search).get('rt_origin')
  if (window.parent === window || !rtOrigin) return ''
  return new Promise((resolve) => {
    const done = (a: string) => {
      window.removeEventListener('message', onMessage)
      clearTimeout(timer)
      resolve(a)
    }
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== rtOrigin || ev.data?.type !== 'call-record:assertion' || typeof ev.data.assertion !== 'string') return
      setAssertion(ev.data.assertion)
      done(ev.data.assertion)
    }
    const timer = setTimeout(() => done(''), timeoutMs)
    window.addEventListener('message', onMessage)
    window.parent.postMessage({ type: 'call-record:need-assertion' }, rtOrigin)
  })
}
