# call-record-ui

Front end of **RT Call Q&A Capture**. It is a static bundle with two pages, built on the Call Record Service API of rt-external-api (`/api/v1/call-records`). The full API contract is in rt-external-api's `docs/api/call-record-api-contract.md`.

| Page | Who uses it | What it does |
|---|---|---|
| `widget.html` | CS and NOC L2 agents | The **Phone calls** panel of an RT ticket, shown in an iframe on the ticket page. Agents list, log, view and edit the ticket's calls. For each new call they pick one of their team's categories and answer that category's active question set. |
| `admin.html` | Question admins (`CALL_RECORD_ADMIN_GROUP`) | Manage each team's categories (create, rename, retire, restore) and each category's question set versions: draft, edit questions, preview as an agent, and publish. Also browse the audit log. |
| `index.html` | Developers only | A launcher that signs a test identity with the callrecord-dev server. It is not used in RT. |

Built with Vite, React 19, TypeScript and Tailwind 4. Every page takes its user from the RT-signed assertion; nothing is stored in the browser except that assertion, kept in `sessionStorage`.

## Run it locally

```sh
# 1. rt-external-api dev server: pipeline DB only, with a fake RT for comments.
#    Never deploy it.
cd ../NocAutomationCodeMerge/noc_automation
ENV_FILE=/path/to/dev.env go run ./frontiir/cmd/callrecord-dev   # listens on 127.0.0.1:8090

# 2. This project. Vite proxies /api and /dev to 127.0.0.1:8090.
npm install
npm run dev                      # http://127.0.0.1:5173/
```

The dev `.env` needs:
- the `PIPELINE_DB_*` settings, for a database where `scripts/sql/callrecord_setup.sql` has been run;
- `CALL_RECORD_ASSERTION_SECRET`.

To reach a different API in dev, set `CALL_RECORD_DEV_API=http://host:port` before `npm run dev`.

Open http://127.0.0.1:5173/, pick a person (CS agent, NOC L2 engineer, viewer or question admin), then open the widget or the admin.

| Command | Does |
|---|---|
| `npm run typecheck` | `tsc` with no output files |
| `npm test` | vitest: the form rules in `src/shared/form.ts` |
| `npm run build` | Writes the static bundle to `dist/`, with relative asset paths (`base: './'`) |

## Deploy

### Dev server with Docker Compose

`docker-compose.yaml` runs two containers: `ui` (this bundle on nginx, which also proxies `/api` to the API, so both share one origin) and `api` (call-record-api, built from a checkout next to this one, not published on the host).

```sh
git clone git@git.frontiir.net:sa-dev/call-record-api.git   # fill in call-record-api/.env
git clone git@git.frontiir.net:sa-dev/call-record-ui.git
cd call-record-ui
cp deploy/compose.env.example .env   # UI_PORT, RT_ORIGIN, GO_PACKAGES_ACCESS_TOKEN
docker compose up -d --build         # → http://<server>:8080/admin.html
docker compose ps                    # api must be healthy
docker compose logs -f api
```

- If MariaDB runs on the same server, set `CALL_RECORD_DB_HOST=host.docker.internal` in call-record-api's `.env`.
- Users sign in through RT, which signs the assertion with the API's `CALL_RECORD_ASSERTION_SECRET`. The developer launcher (`index.html`) does not work here: it needs callrecord-dev.

### Other setups

Serve `dist/` as static files. Choose one of two setups:
- **Same origin as rt-external-api (recommended).** Put both behind the same reverse proxy, so `/api/v1/call-records` is same-origin and no CORS is needed.
- **A different origin.** Pass `?api=https://rt-external-api.example` on the page URL, or build with `VITE_API_BASE`. rt-external-api must then allow this origin in CORS, with the `X-RT-Assertion` header.

Send `Content-Security-Policy: frame-ancestors https://<rt-host>` so only RT can frame `widget.html`.

## Embedding in RT (the RT side, done in Mason)

### 1. Sign an assertion for the logged-in user

Sign it server-side for the ticket being shown.
- The format and a Perl example are in the API contract, under "Assertion".
- The payload is `{sub, name, groups, ticket, iat, exp, jti}`, signed with HMAC-SHA256 using `CALL_RECORD_ASSERTION_SECRET`.
- `exp - iat` must not exceed `CALL_RECORD_ASSERTION_MAX_TTL_MINUTES` (default 30).
- For the admin page, sign with `ticket: 0`.

### 2. Render the iframe

```html
<iframe id="call-record-widget" title="Phone calls"
  src="https://<ui-host>/widget.html?ticket=489210&rt_origin=https://<rt-host>#assertion=<signed>"
  style="width:100%;border:0" height="80"></iframe>
```

The assertion goes in the URL **fragment**, so it never reaches a server or proxy log. The page also removes it from the address bar as soon as it loads.

### 3. Answer the page's messages

The page sends every message to `rt_origin` only. It accepts an assertion only when the message comes from that origin.

| Direction | Message | Meaning |
|---|---|---|
| page → RT | `{type: 'call-record:height', height}` | The content height changed. Set the iframe's height to it. |
| page → RT | `{type: 'call-record:need-assertion'}` | The assertion expired (the API returned 401). Sign a new one for the same user and ticket. |
| RT → page | `{type: 'call-record:assertion', assertion}` | The new assertion. The page retries the refused call once. |

If no answer comes within 5 seconds, the page shows the PRD "session expired" message.

```js
const frame = document.getElementById('call-record-widget')
const uiOrigin = 'https://<ui-host>'
window.addEventListener('message', async (ev) => {
  if (ev.origin !== uiOrigin || ev.source !== frame.contentWindow) return
  if (ev.data?.type === 'call-record:height') frame.height = ev.data.height
  if (ev.data?.type === 'call-record:need-assertion') {
    const res = await fetch('/Ticket/CallRecordAssertion.html?id=489210', { credentials: 'same-origin' }) // an RT page that signs one
    const { assertion } = await res.json()
    frame.contentWindow.postMessage({ type: 'call-record:assertion', assertion }, uiOrigin)
  }
})
```

## Layout

```
src/api/        types.ts (API bodies), client.ts (fetch + errors + 401 retry), assertion.ts
src/shared/     form.ts (rules shared by the widget and the admin preview), codes.ts (codes made from labels), QuestionField.tsx, ui.tsx, embed.ts
src/widget/     PhoneCallsWidget.tsx (list), CallForm.tsx (add/edit), CallView.tsx
src/admin/      AdminApp.tsx (sets and versions), VersionPanel.tsx (draft editor, preview, publish), QuestionEditor.tsx, AuditTab.tsx
src/dev/        launcher (development only)
tests/          vitest
```

The browser checks answers with the same rules and messages as the service (`services/call_record_form.go`), so the agent sees problems before saving. The service still checks every answer and is the final authority.
