<!-- refreshed: 2026-06-11 -->
# Architecture

**Analysis Date:** 2026-06-11

## System Overview

```text
┌──────────────────────────────────────────────────────────────────┐
│                        ELECTRON SHELL                             │
│                `main.js` (frameless BrowserWindow)                │
│              Launched via `wait-on http://localhost:3000`          │
└──────────────────────────┬───────────────────────────────────────┘
                           │ loads URL
┌──────────────────────────▼───────────────────────────────────────┐
│                    NEXT.JS APP ROUTER                             │
│              `src/app/` — React 19 + Next.js 16.2.7              │
├──────────────────┬──────────────────┬───────────────────────────┤
│  Public Pages    │  Client Pages    │  API Routes               │
│  `public/`       │  `src/app/*/     │  `src/app/api/*/          │
│  (static assets) │  page.js`        │  route.js`                │
└──────────────────┴──────────────────┴───────────────────────────┘
         │                     │                     │
         │                     │                     │
         ▼                     ▼                     ▼
┌──────────────────────────────────────────────────────────────────┐
│                  DATA LAYER (Node.js + Filesystem)                │
│                                                                   │
│  • In-memory scanJobs map (globalThis.__scanJobs)                │
│  • .scanner-cache/ — MD5-hashed JSON cache (24h TTL)              │
│  • .scanner-cache/{jobId}/files.ndjson — streaming log per job   │
│  • readline stream processing for type queries                    │
└──────────────────────────┬───────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│               NATIVE EXTENSION (Rust / napi-rs)                  │
│                `mft-scanner/` — optional fallback                │
│    Parses NTFS MFT directly via `ntfs` crate (Admin required)    │
│    Currently a stub — returns placeholder data.                   │
└──────────────────────────────────────────────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Root Layout | HTML shell, `<head>` metadata, Electron drag region | `src/app/layout.js` |
| Home Page | Disk listing, scan mode selector, custom path input | `src/app/page.js` |
| Analyze Page | Live scan progress, tabs (overview/types/junk/unused/paths), modals | `src/app/analyze/page.js` |
| Disks API | Queries Win32_LogicalDisk via PowerShell | `src/app/api/disks/route.js` |
| Scan API | Background iterative scan with polling, caching, NDJSON logging | `src/app/api/scan/route.js` |
| MFT Scan API | Native Rust MFT parsing (currently a stub) | `src/app/api/scan/mft/route.js` |
| Scan Type API | Stream-reads NDJSON log to filter files by extension | `src/app/api/scan/type/route.js` |
| Explorer API | Opens file location in OS file manager | `src/app/api/explorer/route.js` |
| Electron Main | Frameless BrowserWindow, loads Next.js dev server | `main.js` |
| Rust Scanner | napi-rs native addon, NTFS MFT parsing (stub) | `mft-scanner/src/lib.rs` |

## Pattern Overview

**Overall:** File-system-scanning Electron desktop app with Next.js frontend, optimized for Windows.

**Key Characteristics:**
- **App Router architecture** — Next.js 16 with `src/app/` route groups
- **Fire-and-forget background scanning** — API route POST kicks off `runScan()`, client polls GET with `jobId`
- **NDJSON streaming for scale** — Large scan results written to log files, stream-read via `readline` for type queries
- **Dual scan engines** — Standard iterative scan (`src/app/api/scan/route.js`) and Rust native MFT scan (`mft-scanner/`) as optional fast path
- **Glassmorphism dark UI** — CSS custom properties in `globals.css`, minimalist dark theme with backdrop blur
- **Single-page analytics** — Entire scan results UI lives in one client component with tab switching
- **Global mutable state** — `globalThis.__scanJobs` for cross-request scan job tracking (no database)

## Layers

**Presentation Layer (React Client Components):**
- Purpose: UI rendering, user interaction, live polling
- Location: `src/app/`
- Contains: `page.js` files (client components with `"use client"`)
- Depends on: Next.js Router, Fetch API for backend calls
- Used by: Browser (Electron WebView)

**API Layer (Next.js Route Handlers):**
- Purpose: Server-side endpoints for disk queries, scanning, file exploration
- Location: `src/app/api/`
- Contains: `route.js` files with `GET`/`POST`/`DELETE` exports
- Depends on: Node.js `fs`, `child_process`, `path`, `crypto`
- Used by: Client pages via fetch

**Scan Engine Layer (Background Iterative Scanner):**
- Purpose: Recursively traverse directories, collect file stats, identify junk/unused files
- Location: `src/app/api/scan/route.js` (the `runScan()` function)
- Depends on: Node.js `fs/promises`, filesystem
- Used by: Scan API POST handler

**Native Extension Layer (Rust napi-rs):**
- Purpose: Blazing-fast MFT parsing for NTFS volumes (requires Admin)
- Location: `mft-scanner/`
- Contains: Rust source (`src/lib.rs`), build config (`Cargo.toml`, `build.rs`)
- Depends on: `napi-rs`, `ntfs` crate (currently stub)
- Used by: MFT Scan API route

**Desktop Shell Layer (Electron):**
- Purpose: Frameless desktop window wrapper
- Location: `main.js`
- Depends on: `electron` package, Next.js dev server
- Used by: End user (double-click desktop app)

## Data Flow

### Primary Request Path — Start a Scan

1. User clicks "Scan Entire Drive" or "Scan Folder" on Home page (`src/app/page.js:128-134`)
2. Browser navigates to `/analyze?path=...&quickScan=true` (`src/app/page.js:38`)
3. Analyze page mounts, calls `POST /api/scan` with `{ targetPath, quickScan }` (`src/app/analyze/page.js:55`)
4. Scan API checks MD5 cache in `.scanner-cache/` — returns cached results if fresh (`src/app/api/scan/route.js:37-46`)
5. If no cache, creates a new `scanJobs[jobId]` entry in `globalThis.__scanJobs` (`src/app/api/scan/route.js:67-72`)
6. Fires background `runScan()` asynchronously, returns initial status and `jobId` (`src/app/api/scan/route.js:75-88`)
7. Client starts polling `GET /api/scan?jobId=<id>` every 250ms (`src/app/analyze/page.js:81-114`)
8. Poll endpoint returns current progress and incremental stats (`src/app/api/scan/route.js:92-120`)
9. When complete, results are cached to `.scanner-cache/{hash}.json` (`src/app/api/scan/route.js:335`)
10. Last poll returns `{ status: "complete", stats }`, client renders results (`src/app/analyze/page.js:89-95`)

### Background Scan Engine Flow

1. `runScan()` populates a directory queue (`dirQueue`) starting from `targetPath` (`src/app/api/scan/route.js:134`)
2. Layer 1 — Directory Discovery: up to 100 concurrent `fs.readdir` calls (`src/app/api/scan/route.js:233-275`)
3. Layer 2 — File Stats: up to 200 concurrent `fs.stat` calls aggregated in `statQueue` (`src/app/api/scan/route.js:278-317`)
4. Each file is logged as NDJSON to `.scanner-cache/{jobId}/files.ndjson` (`src/app/api/scan/route.js:289-290`)
5. Empty files and files >500MB tagged as "junk" (`src/app/api/scan/route.js:292-296`)
6. Files unmodified for 30+ days tagged as "unused" (`src/app/api/scan/route.js:298-300`)
7. Top 100 largest files tracked (`src/app/api/scan/route.js:302-306`)
8. First 1000 file paths sampled in `allPaths` (`src/app/api/scan/route.js:308-310`)
9. Scans can be cancelled mid-flight via token invalidation (`src/app/api/scan/route.js:225-229`)

### File Type Detail Query Flow

1. User clicks a file extension in the "Types" tab (`src/app/analyze/page.js:282-293`)
2. Client fetches `GET /api/scan/type?jobId=<id>&type=<ext>` (`src/app/analyze/page.js:286`)
3. Type API stream-reads the NDJSON log file via `readline` (`src/app/api/scan/type/route.js:29-55`)
4. Filters entries matching the requested extension, returns top 500 by size

**State Management:**
- **Scan jobs**: Stored in `globalThis.__scanJobs` — a global mutable JavaScript object shared across all requests in the Node.js process
- **Scan results**: Persisted to `.scanner-cache/{md5hash}.json` with a 24-hour TTL
- **File logs**: NDJSON stream written to `.scanner-cache/{jobId}/files.ndjson` — not cached, read on demand
- **UI state**: React `useState` hooks in client components for loading, stats, active tab, modals

## Key Abstractions

**ScanJob (implicit):**
- Purpose: Represents a running or completed scan operation
- Location: `src/app/api/scan/route.js` (lines 67-72, 128-129)
- Shape:
  ```js
  {
    status: "running" | "complete" | "error",
    token: string,           // random token for cancellation
    progress: { filesScanned, foldersScanned, totalSize, message },
    stats: { totalSize, fileCount, folderCount, typeDistribution, junkFiles, unusedFiles, largestFiles, allPaths },
    error: string            // only if status === "error"
  }
  ```

**ScanStats (implicit):**
- Purpose: Aggregated scan results data structure
- Location: `src/app/api/scan/route.js` (lines 59-63), returned to client
- Shape:
  ```js
  {
    totalSize: number,
    fileCount: number,
    folderCount: number,
    typeDistribution: { [ext]: { count: number, size: number } },
    junkFiles: Array<{ path, type, size }>,
    unusedFiles: Array<{ path, size, lastModified }>,
    largestFiles: Array<{ path, size, ext }>,
    allPaths: string[],
    cached: boolean
  }
  ```

**NDJSON Log:**
- Purpose: Append-only streaming file log for individual file records
- Location: `.scanner-cache/{jobId}/files.ndjson`
- Format: `{"p":"<path>","s":<size>,"e":"<ext>"}\n` per line

**ScannedFile (Rust):**
- Purpose: NAPI object returned from native MFT scanner
- Location: `mft-scanner/src/lib.rs` (lines 8-13)
- Shape (Rust struct):
  ```rust
  struct ScannedFile {
    path: String,
    size: i64,
    ext: String,
  }
  ```

## Entry Points

**Home Page:**
- Location: `src/app/page.js`
- Triggers: Browser navigates to `/`
- Responsibilities: Show available disks via `GET /api/disks`, offer scan mode toggle, accept custom folder path

**Analyze Page:**
- Location: `src/app/analyze/page.js`
- Triggers: Browser navigates to `/analyze?path=<path>&quickScan=<bool>`
- Responsibilities: Initiate scan, poll for progress, display results in 5 tabs (overview, types, junk, unused, paths), modal file details

**Root Layout:**
- Location: `src/app/layout.js`
- Triggers: Every page load (App Router wrapper)
- Responsibilities: Render HTML shell, set metadata, include drag region for Electron, apply global CSS

**Electron Entry:**
- Location: `main.js`
- Triggers: `electron .` command
- Responsibilities: Create frameless browser window, load Next.js dev URL, handle window lifecycle

## Architectural Constraints

- **Threading:** Single-threaded Node.js event loop; scan concurrency achieved via async concurrent `fs.readdir` (100) and `fs.stat` (200) in `runScan()` — CPU contention possible on very large directories
- **Global state:** `globalThis.__scanJobs` at `src/app/api/scan/route.js:10` — module-level singleton shared across all requests; lost on process restart; not persisted
- **Windows-only features:** PowerShell disk query (`Get-CimInstance Win32_LogicalDisk`), raw volume device access for MFT, `explorer.exe` integration — app is heavily Windows-specific
- **Memory bound:** `stats.junkFiles` capped at 5000, `stats.unusedFiles` capped at 5000, `stats.largestFiles` capped at 100, `stats.allPaths` capped at 1000 — prevents OOM on large drives
- **No database:** All state is in-memory (scan jobs) or filesystem (cache, logs); no PostgreSQL, SQLite, etc.
- **No TypeScript:** Entire codebase uses plain JavaScript; `jsconfig.json` provides `@/` path alias

## Anti-Patterns

### Global Mutable State via `globalThis`

**What happens:** `globalThis.__scanJobs` at `src/app/api/scan/route.js:10` stores scan state in a global mutable object with no synchronization.
**Why it's wrong:** In production Next.js deployments with multiple serverless instances, each instance has its own `globalThis` — polling requests may hit a different instance and find no job. Also, there's no cleanup on server restart and no persistence.
**Do this instead:** Use a proper database or at minimum a filesystem-based job store (e.g., `.scanner-cache/jobs/` with JSON files). For serverless, use Vercel KV or similar.

### Fire-and-Forget Background Async with No Lifecycle Management

**What happens:** `POST /api/scan` calls `runScan()` without `await`, creating a background promise with no process-wide tracking (`src/app/api/scan/route.js:75`).
**Why it's wrong:** If the serverless function times out or the Node process restarts, the scan is silently lost. The caller has no way to know the process died.
**Do this instead:** Use a job queue (Bull, Agenda) or at minimum write a "scan_started" marker file before returning, and have the background process update it.

### Stub Native Module with Fallback to Null

**What happens:** `mft-scanner` is loaded with a try/catch and falls back to `null` if not built (`src/app/api/scan/mft/route.js:9-15`).
**Why it's wrong:** The API endpoint returns a 501 with a confusing error message instead of gracefully falling back to the standard scanner.
**Do this instead:** Make the standard scanner try the MFT path when available, or build the native addon as an optional dependency with a clear setup script.

## Error Handling

**Strategy:** Try/catch with JSON error responses.

**Patterns:**
- API routes wrap handlers in try/catch, return `{ error: string }` with appropriate HTTP status codes (`src/app/api/disks/route.js:19-23`, `src/app/api/scan/mft/route.js:70-73`)
- Background scan errors are caught in `runScan().catch()` and stored in `scanJobs[jobId].error` (`src/app/api/scan/route.js:75-81`)
- Client-side fetch calls use `.catch()` for silent failure on network errors during polling (`src/app/analyze/page.js:112`)
- Client parses `data.status` fields ("running", "complete", "error", "not_found") to drive UI states

## Cross-Cutting Concerns

**Logging:** Console-based (`console.error`) for error logging in API routes; NDJSON files for scan result data; no structured logging library.

**Validation:** Minimal input validation — `targetPath` presence check (`src/app/api/scan/route.js:28-30`) and body parse try/catch (`src/app/api/scan/route.js:23-25`); no path sanitization for directory traversal.

**Authentication:** None — this is a local desktop application with no auth layer.

**Configuration:** `.env*` files gitignored; environment configuration uses `process.env` implicitly (e.g., `process.cwd()`, `process.platform`); no config library.

---

*Architecture analysis: 2026-06-11*
