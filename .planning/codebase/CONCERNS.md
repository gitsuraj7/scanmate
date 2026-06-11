# Codebase Concerns

**Analysis Date:** 2026-06-11

## Tech Debt

### Swallowed Errors Everywhere

**Issue:** Multiple `.catch(() => {})` and empty-catch patterns silently discard errors, making debugging and monitoring nearly impossible.

**Files:**
- `src/app/api/scan/route.js` — lines 32, 144, 147, 270, 313, 335
- `src/app/api/scan/route.js:270` — `.catch(() => {})` on `fs.readdir` failures
- `src/app/api/scan/route.js:313` — `.catch(() => {})` on `fs.stat` failures
- `src/app/analyze/page.js:112` — `catch (pollErr) { // Ignore network errors and retry }` silently swallows polling failures

**Impact:** Silent failures in the file scanner cause incomplete results with no indication to the user. Network errors during polling are invisible.

**Fix approach:** Log all errors with context (file path, operation). At minimum use `console.warn` or structured logging. Surface critical failures (permission denied on target root) to the user.

---

### Global Mutable State on `globalThis`

**Issue:** Scan jobs are stored as a mutable object on `globalThis.__scanJobs`, shared across all requests in the Node process. Multiple concurrent scans mutate the same object without synchronization.

**Files:**
- `src/app/api/scan/route.js:10` — `const scanJobs = globalThis.__scanJobs || (globalThis.__scanJobs = {});`
- `src/app/api/scan/route.js:67-72` — mutable job state written from request handler
- `src/app/api/scan/route.js:128-344` — background scan mutates same object

**Impact:** State corruption under concurrent scan requests. Lost jobs if server restarts. Not compatible with serverless/edge runtimes or multi-process deployments. The scan token mechanism (line 65-66, 77-80) attempts to mitigate but doesn't fully prevent races.

**Fix approach:** Use a proper job queue (Bull, Redis, or in-memory Map with mutex). Clean up completed/errored jobs proactively. Consider stateless design where scan progress is written to cache directly.

---

### Mixed Module Systems (ESM + CommonJS)

**Issue:** The codebase uses ESM `import`/`export` throughout but drops into `require()` for `fs.createWriteStream` in the scanner.

**Files:**
- `src/app/api/scan/route.js:150` — `const fsStream = require("fs").createWriteStream(...)`

**Impact:** Inconsistent module patterns. If Next.js tree-shaking or bundling changes, this could break. Prevents full ESM optimization.

**Fix approach:** Use `import fs from "fs"` or `import { createWriteStream } from "fs"` instead of `require`.

---

### Unused Boilerplate Files

**Issue:** Next.js default boilerplate files remain but are not used by the application (which uses inline styles and `globals.css`).

**Files:**
- `src/app/page.module.css` — Not imported by any component. The `Home` component in `page.js` uses inline styles only.
- `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg`, `public/window.svg` — Default Next.js starter SVGs, not referenced.

**Impact:** Visual clutter and maintenance overhead. Confusing for new developers.

**Fix approach:** Remove unused boilerplate files.

---

### No Linting or Formatting Configuration

**Issue:** No ESLint, Prettier, or Biome configuration files found. Code formatting is inconsistent.

**Files:**
- Root directory — no `.eslintrc.*`, `.prettierrc*`, `eslint.config.*`, or `biome.json`
- `package.json` — `"lint": "next lint"` script exists but uses Next.js default linting only

**Impact:** Code style inconsistencies. No automated enforcement. Commits can contain formatting issues, unused imports, or basic errors.

**Fix approach:** Add ESLint with recommended rules, Prettier for formatting, and a lint-staged hook.

---

### Cache Directory Not in `.gitignore`

**Issue:** `.scanner-cache/` is a runtime directory that stores scan results as JSON files and NDJSON logs, but it is not listed in `.gitignore`.

**Files:**
- `.gitignore` — does not include `.scanner-cache/`
- `.scanner-cache/` — contains 3 cache JSON files with potentially large scan data

**Impact:** Risk of committing large cache files to version control. Cache files may contain file paths that reveal user's directory structure.

**Fix approach:** Add `.scanner-cache/` and `.scanner-cache/**` to `.gitignore`.

---

### `package.json` Uses Unpinned Dependency Versions

**Issue:** All dependencies use caret (`^`) version ranges with no lockfile committed review (package-lock.json exists but is not discussed).

**Files:**
- `package.json` — all dependencies use `^` ranges (e.g., `"next": "16.2.7"` — wait, this is pinned, but others like `"fdir": "^6.5.0"`, `"p-limit": "^7.3.0"` use carets)

**Impact:** Builds may produce different results across environments due to minor/patch version drift. No reproducible builds guarantee.

**Fix approach:** Pin exact versions for all dependencies. Commit and review lockfile changes.

---

## Known Bugs

### Polling Interval Not Properly Managed on Re-Scan

**Symptoms:** When "Force Rescan" is clicked, `startScan(true)` is called, which clears the existing interval. However, the old interval's final tick may fire after being cleared if it was already queued. The new scan also fires off a POST request, but the cleanup at line 129-134 may not run if the component doesn't unmount.

**Files:**
- `src/app/analyze/page.js:44-120` — `startScan` function
- `src/app/analyze/page.js:129-134` — cleanup on unmount only

**Trigger:**
1. Navigate to analyze page
2. Click "Force Rescan" rapidly multiple times

**Workaround:** Allow initial scan to complete before clicking Force Rescan.

---

### Explorer API Command Injection

**Symptoms:** The `explorer` API passes user-supplied `filePath` directly into a shell command without sanitization.

**Files:**
- `src/app/api/explorer/route.js:20` — `` exec(`explorer.exe /select,"${normalizedPath}"`) ``
- `src/app/api/explorer/route.js:29` — `` exec(`${command} -R "${filePath}"`) ``

**Trigger:** A crafted `filePath` containing shell metacharacters (e.g., `"; rm -rf /"` or `"& calc.exe"`) could execute arbitrary commands. The `path.normalize()` call provides no security against this.

**Impact:** **Critical.** An attacker who can send requests to this endpoint can execute arbitrary shell commands with the privileges of the Node.js process. While this is a local/desktop app, a malicious Electron renderer or XSS could exploit this for privilege escalation.

**Fix approach:** Use `child_process.spawn` with arguments array instead of `exec` with string concatenation. Validate the path is a valid absolute path and contains no shell metacharacters. Or use Electron's `shell.showItemInFolder()` API.

---

### Unused Files Collection Uses Access Time Instead of Modification Time

**Symptoms:** "Unused Files (>30 Days)" uses `mtimeMs` (modification time) to determine if a file is unused, but modification time changes when a file is edited, not when it was last accessed.

**Files:**
- `src/app/api/scan/route.js:298` — `if (now - s.mtimeMs > THIRTY_DAYS_MS)`

**Impact:** Files that were recently read but not modified are incorrectly classified as "unused." A file could be actively used (opened every day) but never modified, and it would still appear in the unused list once 30 days pass since its last edit.

**Fix approach:** Use `atimeMs` (access time) in addition to `mtimeMs`, or clearly rename the feature to "Files Not Modified in >30 Days."

---

### Empty Files Shown as Junk But They May Be Intentional

**Symptoms:** Empty files (0 bytes) are always classified as "junk" without considering common legitimate empty files (e.g., `__init__.py`, `.gitkeep`, lock files).

**Files:**
- `src/app/api/scan/route.js:292-293` — `if (s.size === 0 && stats.junkFiles.length < 5000)`

**Impact:** Users may be misled into deleting important empty placeholder files.

**Fix approach:** Add an allowlist for common legitimate empty files. Show a warning that some empty files may be intentional.

---

## Security Considerations

### Command Injection in Explorer API (Critical)

**Issue:** User-supplied file path interpolated into shell command. Fully detailed above in Known Bugs.

**Files:** `src/app/api/explorer/route.js:20-34`

**Current mitigation:** Only `path.normalize()` is called, which does NOT prevent injection.

**Recommendations:**
1. Replace `exec()` with `spawn()` and pass arguments as an array.
2. Reject paths containing `;`, `&`, `` ` ``, `$`, `|`, `(`, `)`, `\n`, or whitespace-only segments.
3. Validate that the path exists on disk before attempting to open in explorer.
4. For Electron builds, use `shell.openPath()` or `shell.showItemInFolder()` instead of shelling out.
5. Add input length limits (MAX_PATH on Windows is 260, extended is 32,767).

---

### No Input Validation on Scan Path

**Issue:** `targetPath` from the scan API is used directly to traverse the filesystem with no validation beyond being a truthy string.

**Files:**
- `src/app/api/scan/route.js:27-30` — only checks `if (!targetPath)`
- `src/app/page.js:38` — user types any path they want

**Risk:** An attacker could pass paths like `\\\\network\\share` (network UNC paths) causing the scanner to crawl network shares. Or pass device paths like `\\\\.\\PhysicalDrive0` causing hangs.

**Current mitigation:** None.

**Recommendations:**
1. Validate path is a valid local absolute path.
2. Check that the path exists before scanning.
3. Reject network UNC paths or require explicit user confirmation.
4. Add a path depth limit to prevent excessively deep directory structures.

---

### Electron Security Configuration

**Issue:** The Electron `main.js` uses conservative settings (`nodeIntegration: false`, `contextIsolation: true`) but does not set a `Content-Security-Policy` header and loads from `localhost:3000` without HTTPS verification.

**Files:**
- `main.js:14-15` — `nodeIntegration: false`, `contextIsolation: true`

**Risk:** Without CSP, a compromised renderer could exfiltrate scanned file data.

**Recommendations:**
1. Set a strict Content-Security-Policy via `session.defaultSession.webRequest.onHeadersReceived`.
2. Disable `remote` module.
3. Use `will-navigate` and `did-navigate` event handlers to restrict navigation.

---

## Performance Bottlenecks

### Unbounded File Log File (NDJSON)

**Problem:** The scanner writes every file to an NDJSON log file (`files.ndjson`) that grows with the total file count. For a drive with 200K+ files, this log file can be dozens of megabytes.

**Files:**
- `src/app/api/scan/route.js:150` — creates write stream to NDJSON log
- `src/app/api/scan/route.js:289-290` — writes every file to log
- `src/app/api/scan/type/route.js:29-55` — reads full NDJSON file to filter by type

**Cause:** The NDJSON log is written for ALL files but only used by the "types" tab to show files by extension. This is significant I/O overhead.

**Improvement path:**
1. Only write files to NDJSON when they'll actually be queried (or make it optional).
2. Store per-type file lists in memory or index the NDJSON file.
3. Consider bounded-size ring buffer instead of full log.

---

### Inefficient Large Files Sorting

**Problem:** `largestFiles` array grows to 200 items, sorts, then truncates to 100 — for every single file processed. This O(n log n) operation per file is wasteful.

**Files:**
- `src/app/api/scan/route.js:302-306` — sort entire array every time a file is added

**Cause:** Each file insertion triggers a full sort of up to 200 items.

**Improvement path:**
1. Use a min-heap (priority queue) of fixed size 100 to maintain top-N largest files.
2. Or defer sorting until scan completion.
3. Insert in sorted position using binary search.

---

### `largestFiles` Array Grows Then Shrinks

**Problem:** The array grows to 200, sorts, and truncates to 100, repeated for EVERY file. This means it expands to 200 entries for each file after the 100th.

**Files:**
- `src/app/api/scan/route.js:302-306`

**Cause:** The code always pushes first, then trims. After the first trim to 100, the next file pushes to 101 and... wait, looking more closely: it pushes, checks if > 200, sorts, truncates to 100. So it grows from 100 to 200, sorts, back to 100. Then the next file pushes to 101, and it doesn't re-sort until it reaches 200 again. So actually this is less bad, but the sort still triggers periodically.

**Improvement path:** Use a proper bounded data structure.

---

### 250ms Polling with No Backoff

**Problem:** The frontend polls `/api/scan` every 250ms regardless of scan duration. For long scans (minutes/hours), this generates thousands of unnecessary requests.

**Files:**
- `src/app/analyze/page.js:114` — `setInterval(async () => {...}, 250);`

**Cause:** Fixed polling interval with no adaptive backoff.

**Improvement path:**
1. Use exponential backoff: start at 500ms, increase to max 5s for long scans.
2. Consider WebSocket or Server-Sent Events for real-time progress.
3. Reduce poll frequency to 1-2 seconds; 250ms is unnecessary for file system operations.

---

## Fragile Areas

### Background Scan Function (`runScan`)

**Files:**
- `src/app/api/scan/route.js:123-345` — entire `runScan` function

**Why fragile:**
- **No timeout:** A stuck directory (e.g., network drive, permission loop) causes the scan to hang forever.
- **Self-recursive `pump()` pattern:** Recursive calls via `.finally(() => pump())` create deep call stacks for large directories. The `.finally` callback chains can stack unboundedly.
- **Token-based cancellation is best-effort:** If `pump()` is in the middle of async operations when `scanToken` changes, those operations continue.
- **No error isolation:** A single permission-denied directory terminates the entire scan for that directory's subtree (because the error is caught and ignored), but the parent's `pump()` continues — this is actually OK, but the silent failure is not.
- **Race condition on scan job deletion:** The GET handler deletes the job after delivering it. If the background scan writes to the job after deletion, data is lost.

**Test coverage:** None.

**Safe modification:** Add timeout. Wrap `pump()` in a try-catch at the top level. Add proper cancellation with AbortController. Add Redis or database persistence.

---

### Scan API Route — Single File with Too Many Responsibilities

**Files:**
- `src/app/api/scan/route.js` (345 lines)

**Why fragile:**
- Handles POST (start scan), GET (poll scan), cache management, background execution, progress tracking, file logging, and exclusion logic — all in one file.
- The `runScan` function (lines 123-345) is a single monolithic async function with deeply nested logic.
- Two independent async control flows (directory discovery + file stat) operating on shared mutable state with no synchronization.

**Safe modification:** Split into separate modules:
- `scanner/worker.js` — the background scan logic
- `scanner/cache.js` — cache read/write
- `scanner/exclusions.js` — exclusion rules
- `scanner/progress.js` — progress tracking
- Keep only HTTP handlers in the route file.

---

## Scaling Limits

### In-Memory Scan Jobs

**Current capacity:** Single process, single-threaded Node.js event loop.

**Limit:** At 200K+ files, the scan state object (`stats`) in memory contains:
- `typeDistribution` — object with dozens of keys, each with count + size
- `junkFiles` — up to 5000 entries
- `unusedFiles` — up to 5000 entries
- `largestFiles` — 100 entries
- `allPaths` — up to 1000 entries
- Plus the NDJSON log file on disk

Total memory per scan: potentially 10-50MB for a large drive.

**Scaling path:**
1. Paginate `allPaths` — store on disk instead of memory.
2. Store scan results in a database or dedicated cache store.
3. Use streaming for large result sets rather than loading everything at once.
4. Implement scan result TTL and auto-cleanup.

---

### Hardcoded Windows Path Exclusions

**Files:**
- `src/app/api/scan/route.js:152-168` — hardcoded exclusion paths

**Issue:** Exclusion paths are hardcoded to English Windows paths (`"c:\\windows"`, `"c:\\program files"`, `"c:\\program files (x86)"`, `"c:\\programdata"`). These paths differ on:
- Non-English Windows installations (e.g., German: `"C:\\Programme"`, French: `"C:\\Programmes"`)
- Systems where Windows is installed on a different drive letter
- Systems using case-sensitive paths

**Impact:** Quick scan on non-English Windows systems will still crawl system directories, negating the performance benefit.

**Fix approach:** Use environment variables like `%WINDIR%`, `%PROGRAMFILES%`, `%PROGRAMDATA%` via `process.env` or WMI queries to get actual system paths.

---

## Dependencies at Risk

### Electron Version

**Package:** `electron: "^42.3.3"`

**Risk:** Very recent major version (v42). High risk of breaking changes between minor updates due to the caret range. Electron's rapid release cycle means v42 may have stability issues.

**Impact:** Potentially broken Electron shell integration. Frameless window behavior may change.

**Migration plan:** Pin exact version. Follow Electron's breaking change blog.

---

### Next.js Version

**Package:** `next: "16.2.7"`

**Risk:** This is a very new major version (v16). The `AGENTS.md` explicitly warns: "This is NOT the Next.js you know — breaking changes, APIs, conventions, and file structure may all differ from your training data."

**Impact:** Unforeseen API changes could break the build. The `output: 'standalone'` config may behave differently from expectations.

**Migration plan:** Pin exact version. Read `node_modules/next/dist/docs/` before making changes. Monitor Next.js 16 changelog.

---

## Missing Critical Features

### No Error Boundaries

**Problem:** No React error boundaries anywhere. Any unhandled error in a component will crash the entire app with a white screen.

**Files:**
- `src/app/layout.js` — no error boundary wrapper
- `src/app/analyze/page.js` — complex state with no error boundary

**Blocks:** Graceful error recovery. Users get blank screen instead of "Something went wrong" message.

---

### No Test Coverage

**Problem:** Zero test files found in the entire project. No Jest, Vitest, Playwright, or any other test framework is installed or configured.

**Files:** Entire project.

**Risk:** Every change is manual-test-only. Regressions are guaranteed.

---

### No CI/CD Pipeline

**Problem:** No CI configuration (GitHub Actions, GitLab CI, etc.) detected. No pre-commit hooks, no automated linting or testing.

**Files:** Root directory — no `.github/`, `.gitlab-ci.yml`, or similar.

**Risk:** No automated quality gates. Code can be committed with lint errors, failed tests, or security issues.

---

## Test Coverage Gaps

**What's not tested:** Everything. Zero test files exist in the project source.

- `src/app/api/scan/route.js` — Critical scanning logic with background workers, caching, exclusion rules. No tests at any level.
- `src/app/api/scan/type/route.js` — NDJSON parsing and filtering logic.
- `src/app/api/explorer/route.js` — Shell command execution with path handling.
- `src/app/api/disks/route.js` — PowerShell invocation and JSON parsing.
- `src/app/analyze/page.js` — Complex UI state machine with polling, progress tracking, modals.
- `src/app/page.js` — Disk listing and navigation logic.

**Risk:** Any refactoring or bug fix has high probability of regressions.

**Priority:** High. The scanner logic especially needs integration tests with controlled directory structures.

---

*Concerns audit: 2026-06-11*
