import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initAssertion } from '../api/assertion'
import { reportHeight } from '../shared/embed'
import { Alert } from '../shared/ui'
import '../styles.css'
import { PhoneCallsWidget } from './PhoneCallsWidget'

initAssertion()
const ticketId = Number(new URLSearchParams(window.location.search).get('ticket'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <main className="p-2 font-sans text-slate-900">
      {Number.isInteger(ticketId) && ticketId > 0
        ? <PhoneCallsWidget ticketId={ticketId} />
        : <Alert><p>No ticket given: open this page as widget.html?ticket=&lt;id&gt;.</p></Alert>}
    </main>
  </StrictMode>,
)
reportHeight()
