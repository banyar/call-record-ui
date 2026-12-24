import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { saveDevIdentity, signDevAssertion, type DevIdentity } from '../api/assertion'
import { Alert, Button } from '../shared/ui'
import '../styles.css'

// Developer launcher: signs an assertion with the callrecord-dev server and
// opens the widget or the admin as that person. Never part of RT.
// Two cards: the agent view (the ticket widget) and the admin view (question
// sets). Each opens in its own tab, so both can stay open side by side; each
// tab keeps its own identity in sessionStorage.
const AGENTS: Record<string, DevIdentity> = {
  'CS agent': { user: 'aye.aye', name: 'Aye Aye', groups: 'CS', ticket: '489210' },
  'NOC L2 engineer': { user: 'kyaw.zin', name: 'Kyaw Zin', groups: 'NOC_L2', ticket: '489210' },
  'Viewer (no team)': { user: 'viewer', name: 'Read Only', groups: 'Everyone', ticket: '489210' },
}
const ADMIN: DevIdentity = { user: 'admin.su', name: 'Su Admin', groups: 'CallQA-Admins', ticket: '0' }

const inp = 'w-full rounded border border-[#d1d9e4] bg-white px-2.5 py-1.5 text-sm font-normal text-slate-900'
type Page = 'widget' | 'admin'

async function open(page: Page, id: DevIdentity) {
  const a = await signDevAssertion(id)
  // Saved before window.open: the new tab starts with a copy of this tab's
  // sessionStorage, so it can sign a fresh assertion as the same person.
  saveDevIdentity(id)
  const q = page === 'widget' ? `?ticket=${encodeURIComponent(id.ticket)}` : ''
  const url = `./${page}.html${q}#assertion=${encodeURIComponent(a)}`
  if (!window.open(url, `call-record-${page}`)) window.location.href = url
}

function Fields({ id, set, keys }: { id: DevIdentity; set: (v: DevIdentity) => void; keys: (keyof DevIdentity)[] }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {keys.map((k) => (
        <label key={k} className="block text-xs font-semibold text-slate-600">{k}
          <input className={inp} value={id[k]} onChange={(e) => set({ ...id, [k]: e.target.value })} />
        </label>
      ))}
    </div>
  )
}

function Card({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col rounded-lg border border-[#d1d9e4] bg-white shadow-sm">
      <header className="rounded-t-lg bg-[#1b4965] px-4 py-3 text-white">
        <h2 className="text-sm font-semibold">{title}</h2>
        <p className="text-xs text-white/75">{subtitle}</p>
      </header>
      <div className="flex flex-1 flex-col gap-4 p-4">{children}</div>
    </section>
  )
}

function Launcher() {
  const [agentKey, setAgentKey] = useState('CS agent')
  const [agent, setAgent] = useState<DevIdentity>(AGENTS['CS agent'])
  const [admin, setAdmin] = useState<DevIdentity>(ADMIN)
  const [error, setError] = useState('')

  const go = async (page: Page, id: DevIdentity) => {
    setError('')
    try {
      await open(page, id)
    } catch (e) {
      setError(`${e}. Is the callrecord-dev server running (go run ./frontiir/cmd/callrecord-dev)?`)
    }
  }

  return (
    <div className="min-h-screen bg-[#f3f5f8] font-sans text-slate-900">
      <div className="bg-[#1b3a57] px-6 py-3 text-white">
        <h1 className="text-base font-semibold">Call Record UI · dev launcher</h1>
        <p className="text-xs text-white/70">In RT, the ticket page signs the assertion. Here the callrecord-dev server signs it for whoever you pick. Each view opens in its own tab.</p>
      </div>
      <main className="mx-auto grid max-w-5xl gap-5 p-6 md:grid-cols-2">
        <Card title="Agent view · ticket widget" subtitle="What CS / NOC staff see on an RT ticket: Phone Calls list, Add Call Record, View Q&A.">
          <div className="flex flex-wrap gap-2">
            {Object.entries(AGENTS).map(([k, p]) => (
              <button
                key={k}
                type="button"
                onClick={() => { setAgentKey(k); setAgent(p) }}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${agentKey === k ? 'border-[#1b4965] bg-[#1b4965] text-white' : 'border-[#d1d9e4] bg-white text-slate-700 hover:bg-slate-50'}`}
              >{k}</button>
            ))}
          </div>
          <Fields id={agent} set={(v) => { setAgentKey(''); setAgent(v) }} keys={['user', 'name', 'groups', 'ticket']} />
          <p className="text-xs text-slate-500">groups decides the team: a team group of CALL_RECORD_TEAM_GROUPS (CS, NOC_L2, …) can add calls; any other group only reads.</p>
          <div className="mt-auto"><Button variant="primary" onClick={() => void go('widget', agent)}>Open agent view</Button></div>
        </Card>

        <Card title="Admin view · question admin" subtitle="Where question admins manage categories and their question sets: drafts, publish, versions, audit log.">
          <Fields id={admin} set={setAdmin} keys={['user', 'name', 'groups']} />
          <p className="text-xs text-slate-500">groups must include the admin group the server is set up with (CALL_RECORD_ADMIN_GROUP, default CallQA-Admins); otherwise the admin page answers 403.</p>
          <div className="mt-auto"><Button variant="primary" onClick={() => void go('admin', admin)}>Open admin view</Button></div>
        </Card>
        {error && <div className="md:col-span-2"><Alert><p>{error}</p></Alert></div>}
      </main>
    </div>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Launcher /></StrictMode>)
