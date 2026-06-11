# Codebase Structure

**Analysis Date:** 2026-06-11

## Directory Layout

```
check/                          # Project root
├── main.js                     # Electron main process (frameless BrowserWindow)
├── package.json                # Node.js project manifest (Next.js + Electron)
├── next.config.mjs             # Next.js config (standalone output)
├── jsconfig.json               # JS config with @/ path alias -> src/
├── AGENTS.md                   # Next.js agent instructions
├── CLAUDE.md                   # Claude-specific project instructions
│
├── src/                        # Application source code
│   └── app/                    # Next.js App Router
│       ├── globals.css         # Global CSS with glassmorphism dark theme
│       ├── layout.js           # Root layout (HTML shell, drag region)
│       ├── page.js             # Home page (disk listing, scan mode toggle)
│       ├── page.module.css     # Home page CSS module (unused in favor of globals.css)
│       ├── favicon.ico         # Favicon
│       ├── analyze/
│       │   └── page.js         # Analyze page (scan results, 5 tabs, modals)
│       └── api/
│           ├── disks/
│           │   └── route.js    # GET /api/disks — list Windows drives via PowerShell
│           ├── scan/
│           │   ├── route.js    # POST /api/scan — start scan; GET /api/scan — poll
│           │   ├── mft/
│           │   │   └── route.js # POST /api/scan/mft — native Rust MFT scan (stub)
│           │   └── type/
│           │       └── route.js # GET /api/scan/type — filter files by extension
│           └── explorer/
│               └── route.js    # POST /api/explorer — open file in OS explorer
│
├── mft-scanner/                # Rust native addon (napi-rs)
│   ├── Cargo.toml              # Rust project manifest (napi + ntfs crate)
│   ├── build.rs                # napi-build build script
│   ├── package.json            # npm package for napi-rs CLI & build
│   └── src/
│       └── lib.rs              # Rust source — scan_mft() function (stub)
│
├── public/                     # Static assets
│   ├── file.svg
│   ├── globe.svg
│   ├── next.svg
│   ├── vercel.svg
│   └── window.svg
│
├── .next/                      # Next.js build output (gitignored)
├── .scanner-cache/             # Scan result cache + NDJSON logs (gitignored)
│   ├── {md5hash}.json          # Cached scan results (24h TTL)
│   └── {jobId}/
│       └── files.ndjson        # Streaming NDJSON log per scan job
│
├── .planning/                  # GSD planning artifacts
│   └── codebase/
│       ├── ARCHITECTURE.md
│       ├── STRUCTURE.md
│       ├── STACK.md
│       ├── INTEGRATIONS.md
│       ├── CONVENTIONS.md
│       ├── TESTING.md
│       └── CONCERNS.md
│
└── node_modules/               # npm dependencies (gitignored)
```

## Directory Purposes

**`src/app/` — Next.js App Router Pages & Layouts:**
- Purpose: All application routes (pages and API endpoints)
- Contains: React client components, route handlers, global styles
- Key files:
  - `src/app/layout.js` — Root layout with metadata and drag region
  - `src/app/page.js` — Home page (disks list, scan mode, custom path)
  - `src/app/globals.css` — Complete design system (CSS custom properties, glassmorphism, modals)

**`src/app/analyze/` — Scan Results Page:**
- Purpose: Single-page scan results viewer with multiple analysis tabs
- Contains: `page.js` — All scan visualization logic (482 lines of client-side React)
- Key patterns: Polling with `setInterval`, tab-based navigation, modal overlays, `useSearchParams` for input

**`src/app/api/` — HTTP API Route Handlers:**
- Purpose: Server-side endpoints consumed by client pages
- Contains: 5 route modules, each owning a distinct API path
- Key files:
  - `src/app/api/scan/route.js` — Core scan engine (345 lines) with background `runScan()` function
  - `src/app/api/disks/route.js` — PowerShell disk query
  - `src/app/api/explorer/route.js` — OS file manager integration

**`mft-scanner/` — Rust Native Addon:**
- Purpose: Optional high-performance NTFS MFT scanner using napi-rs
- Contains: Rust source, Cargo build config, napi-rs build tooling
- Status: Currently a stub — `scan_mft()` returns placeholder data
- Key files:
  - `mft-scanner/src/lib.rs` — NAPI function `scan_mft()` with ntfs crate dependency
  - `mft-scanner/Cargo.toml` — cdylib crate for napi-rs

**`.scanner-cache/` — Scan Runtime Storage:**
- Purpose: Persistent cache and streaming log storage for scan results
- Contains: MD5-hashed JSON cache files, per-job NDJSON log directories
- Generated: Yes (created at runtime)
- Committed: No (gitignored — runtime data)

**`public/` — Static Assets:**
- Purpose: Serve static files directly
- Contains: SVG icons (file, globe, next, vercel, window)

## Key File Locations

**Entry Points:**
- `main.js`: Electron main process entry — creates frameless BrowserWindow
- `src/app/layout.js`: Next.js App Router root layout
- `src/app/page.js`: Application home page
- `src/app/analyze/page.js`: Scan results page

**Configuration:**
- `package.json`: Project manifest, scripts, dependencies
- `next.config.mjs`: Next.js configuration (standalone output mode)
- `jsconfig.json`: JavaScript path aliases (`@/` → `./src/*`)

**Core Logic:**
- `src/app/api/scan/route.js`: Background file scanner engine — directory traversal, stats aggregation, junk/unused detection, cache management
- `src/app/api/disks/route.js`: Windows disk enumeration via PowerShell
- `mft-scanner/src/lib.rs`: Rust native MFT scanning interface

**Styling:**
- `src/app/globals.css`: Complete design system — CSS custom properties, glassmorphism cards, modals, buttons, inputs, lists, scrollbars, badges, progress bars

## Naming Conventions

**Files:**
- **Pages**: `page.js` (Next.js App Router convention)
- **API routes**: `route.js` (Next.js App Router convention)
- **CSS**: `globals.css` (global styles), `page.module.css` (CSS Modules)
- **Rust**: `lib.rs` (crate root)
- **Electron**: `main.js` (conventional Electron entry)
- **Config**: `*.config.mjs`, `*.json` (standard naming)

**Directories:**
- **API route groups**: Named by resource (`/disks`, `/scan`, `/explorer`) with nested sub-resources (`/scan/mft`, `/scan/type`)
- **Route directories**: Use page name (e.g., `analyze/`)
- **No kebab-case or camelCase pattern enforced** in directory names — mixed conventions observed

## Where to Add New Code

**New Feature / Page:**
- Client page: `src/app/{feature-name}/page.js` — create new App Router directory with `page.js`
- Add to existing navigation in layout or relevant parent page

**New API Endpoint:**
- Implementation: `src/app/api/{resource-name}/route.js` — export `GET`, `POST`, etc. as named functions
- Pattern: Use `NextResponse` from `next/server`, wrap in try/catch, return JSON

**New Analysis Tab on Analyze Page:**
- Primary code: `src/app/analyze/page.js` — add new tab button to the tab bar, add new condition block in the render logic

**New Native Module (Rust):**
- Implementation: `mft-scanner/src/lib.rs` — add new `#[napi]` functions following the existing pattern
- Build: Run `npm run build` in `mft-scanner/` directory

**New Component / Shared UI:**
- Currently no `src/components/` directory exists. Consider creating `src/components/` for reusable UI components.
- Until then, place inline in the page file that uses it.

**Utilities:**
- Currently no `src/lib/` or `src/utils/` directory exists. Consider creating `src/lib/` for shared helpers (e.g., `formatBytes` is duplicated in both `src/app/page.js` and `src/app/analyze/page.js`).

**Styles:**
- Global styles: `src/app/globals.css` — add to CSS custom properties or utility classes
- CSS Modules: `src/app/{feature-name}/page.module.css` — co-located with page

**Tests:**
- No test directory exists yet. If adding tests, create a top-level `__tests__/` directory or use co-located `*.test.js` files per Jest convention.

## Special Directories

**.next/:**
- Purpose: Next.js build output and development artifacts
- Generated: Yes (by `next build` / `next dev`)
- Committed: No (gitignored)

**.scanner-cache/:**
- Purpose: MD5-hashed JSON scan cache + per-job NDJSON streaming logs
- Generated: Yes (at runtime by scan API)
- Committed: No (runtime data, listed in `.gitignore` implicitly)

**.planning/:**
- Purpose: GSD (Goal-driven Software Development) planning artifacts
- Contains: Codebase analysis documents consumed by `/gsd-plan-phase` and `/gsd-execute-phase`
- Generated: Yes (by `/gsd-map-codebase`)
- Committed: Yes (project documentation)

**node_modules/:**
- Purpose: npm package dependencies
- Generated: Yes (by `npm install`)
- Committed: No (gitignored)

---

*Structure analysis: 2026-06-11*
