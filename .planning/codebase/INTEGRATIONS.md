# External Integrations

**Analysis Date:** 2026-06-11

## APIs & External Services

**None detected.** The application is a self-contained desktop tool with no external API dependencies.

**Internal API (Next.js Route Handlers):**
| Route | File | Purpose |
|-------|------|---------|
| `GET /api/disks` | `src/app/api/disks/route.js` | Enumerate local disks via PowerShell `Get-CimInstance Win32_LogicalDisk` |
| `POST /api/scan` | `src/app/api/scan/route.js` | Start a background filesystem scan with streaming progress |
| `GET /api/scan?jobId=` | `src/app/api/scan/route.js` | Poll scan job status/progress from in-memory store |
| `GET /api/scan/type?jobId=&type=` | `src/app/api/scan/type/route.js` | Retrieve files of a specific extension from NDJSON log |
| `POST /api/explorer` | `src/app/api/explorer/route.js` | Open file in OS file manager (`explorer.exe` on Windows) |

## Data Storage

**Databases:**
- None. No database client libraries are installed or used.

**File Storage:**
| Storage | Mechanism | Location |
|---------|-----------|----------|
| Scan cache | JSON files on local filesystem | `.scanner-cache/<md5hash>.json` |
| Scan job logs | NDJSON stream files | `.scanner-cache/<jobId>/files.ndjson` |
| In-memory job progress | `globalThis.__scanJobs` | Runtime memory (Node.js global) |

**Caching:**
- Scan results cached via MD5-hashed JSON files in `.scanner-cache/` with TTL of 24 hours
- No external caching service (Redis, Memcached, etc.)

## Authentication & Identity

**Auth Provider:**
- Not applicable. Desktop application with no user authentication.
- No authentication middleware, sessions, tokens, or OAuth detected.

## Monitoring & Observability

**Error Tracking:**
- None. No Sentry, Datadog, or similar APM library detected.

**Logs:**
- `console.error` used for error output in API routes
- No structured logging framework (no Winston, Pino, etc.)

**Analytics:**
- None detected.

## CI/CD & Deployment

**Hosting:**
- Desktop application distributed via Electron (Windows target)
- No cloud hosting (no Vercel, AWS, etc. configuration)

**CI Pipeline:**
- None. No CI configuration files detected.

## Environment Configuration

**Required env vars:**
- None detected. The application uses no environment variables.

**Secrets location:**
- Not applicable — no secrets, no `.env` files.

## Webhooks & Callbacks

**Incoming:**
- None. The application has no public webhook endpoints.

**Outgoing:**
- None. The application does not call external webhooks.

## OS Integrations

| Integration | Mechanism | File |
|-------------|-----------|------|
| Disk enumeration | PowerShell `Get-CimInstance Win32_LogicalDisk` via `child_process.exec` | `src/app/api/disks/route.js` |
| File explorer reveal | `explorer.exe /select,"path"` via `child_process.exec` | `src/app/api/explorer/route.js` |
| Electron frameless window | BrowserWindow with `frame: false`, `titleBarStyle: 'hidden'` | `main.js` |
| Window drag region | CSS `-webkit-app-region: drag` | `src/app/layout.js`, `src/app/globals.css` |

## External Packages (SDK/Client Analysis)

| Package | Version | Purpose | Used? |
|---------|---------|---------|-------|
| `fdir` | ^6.5.0 | Fast directory crawling | **Unused** in current code; scanner uses native `fs.readdir` |
| `p-limit` | ^7.3.0 | Async concurrency limiting | **Unused** in current code; scanner manages concurrency with counters |
| `sharp` | 0.34.5 | Image processing | **Unused** (installed as Next.js transitive dependency only) |

## Security Considerations

- No external network calls made by the application
- No authentication or authorization concerns
- No secrets or credentials stored in the codebase
- `nodeIntegration: false` and `contextIsolation: true` set in `main.js` (Electron security best practices)
- Filesystem access is local only — no remote path traversal risk

---

*Integration audit: 2026-06-11*
