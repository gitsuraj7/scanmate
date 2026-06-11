# Coding Conventions

**Analysis Date:** 2026-06-11

## Naming Patterns

**Files:**
- kebab-case for all source files — `page.js`, `route.js`, `globals.css`, `layout.js`
- Page route files always named `page.js` (Next.js App Router convention)
- API route files always named `route.js` (Next.js App Router convention)
- Module CSS files match their component name: `page.module.css`

**Functions:**
- camelCase for utility functions — `formatBytes(bytes)`, `handleScan(targetPath)`, `openInExplorer(path)`
- camelCase for event handlers — `startScan`, `handleScan`
- PascalCase for React components — `RootLayout`, `Home`, `AnalyzeContent`, `AnalyzePage`
- PascalCase for exported default components — `export default function Home()`
- `function` keyword used for top-level component declarations and named functions — `export default function AnalyzePage()`

**Variables:**
- camelCase for all local variables — `targetPath`, `quickScan`, `streamProgress`, `activeTab`
- camelCase for React state — `setActiveTab`, `setLoading`, `setStats`
- camelCase for refs — `pollRef`
- Boolean variables named as adjectives or prefixed: `loading`, `error`, `activeTab`, `selectedFile`

**Types:**
- No TypeScript used — all files are `.js` with no type annotations
- No JSDoc type annotations found
- `jsconfig.json` configures `@/*` path alias but no type checking

**Constants:**
- UPPER_SNAKE_CASE for module-level magic numbers — `CACHE_DIR`, `CACHE_TTL_MS`, `THIRTY_DAYS_MS`, `LARGE_FILE_SIZE`, `CONCURRENT_READDIR`, `CONCURRENT_STAT`
- Declared with `const` at the top of the module

## Code Style

**Formatting:**
- 2-space indentation throughout every file
- Semicolons: **inconsistent** — some files use semicolons (`src/app/page.js`), others omit them (`src/app/layout.js`, `src/app/api/explorer/route.js`)
- No trailing commas in objects/arrays (except `package.json`)
- Single quotes preferred (`globals.css`, layout, analyze) but double quotes also used (`page.js`, some API routes)
- No `.prettierrc` or `.editorconfig` found — formatting is manual/inconsistent

**Linting:**
- No project-level ESLint config found (no `.eslintrc.*` in project root)
- Relies on Next.js built-in `next lint` command with default config
- `"lint": "next lint"` script defined in `package.json`

**Language features used:**
- `const` for all variable declarations (no `let` observed, no `var`)
- Arrow functions for inline callbacks: `disks.map((disk) => {...})`, `.catch((err) => {...})`
- Destructuring imports: `import { useEffect, useState } from "react"`
- Optional chaining: `stats?.cached`, `streamProgress?.filesScanned`
- Nullish coalescing: `(streamProgress?.filesScanned || 0)`
- Template literals used for string interpolation: `` `/api/scan?jobId=${currentJobId}` ``
- Short-circuit evaluation for conditional rendering: `{loading && <p>...loading...</p>}`

## Import Organization

**Order:**
1. Next.js modules — `import { NextResponse } from "next/server"`, `import { useRouter } from "next/navigation"`
2. React hooks — `import { useEffect, useState, useCallback, useRef } from "react"`
3. Node.js built-in modules — `import fs from "fs/promises"`, `import path from "path"`, `import crypto from "crypto"`, `import { exec } from "child_process"`, `import readline from "readline"`
4. CSS imports — `import './globals.css'`

**Path Aliases:**
- `@/*` alias configured in `jsconfig.json` mapping to `./src/*`
- Not currently used in any source file (all imports use relative paths)

## Error Handling

**Patterns:**

**API Routes (server-side):**
```javascript
// Wrapped in try/catch with structured error response
export async function POST(request) {
  try {
    const { filePath } = await request.json();
    // ... logic ...
    return NextResponse.json({ status: "success" });
  } catch (error) {
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

// Request validation with early return
if (!filePath) {
  return NextResponse.json({ error: "No path provided" }, { status: 400 });
}
```

**Client Components:**
```javascript
// Promise chain with catch
fetch("/api/disks")
  .then((res) => res.json())
  .then((data) => { /* ... */ })
  .catch((err) => { console.error(err); setLoading(false); });

// try/catch in async functions
try {
  const res = await fetch("/api/scan", { /* ... */ });
  // ...
} catch (err) {
  setError(err.message);
  setLoading(false);
}
```

**Empty catch handlers** — multiple `.catch(() => {})` and `.catch(() => { /* miss */ })` patterns used, notably in the background scanner where failures are silently ignored:
- `src/app/api/scan/route.js` lines 75, 270, 313, 335
- `src/app/api/explorer/route.js` line 22

**Fire-and-forget error handling:**
```javascript
runScan(targetPath, jobId, cacheFile, quickScan, scanToken).catch((err) => {
  console.error("Scanner background error:", err);
  // ...
});
```

## Logging

**Framework:** `console` only — no logging library (winston, pino, etc.)

**Patterns:**
- `console.error` for errors: `console.error(err)`, `console.error("Failed to get disks:", error)`
- No `console.log` or `console.warn` found in application code
- Limited logging — only 4 `console.error` calls across the entire codebase

## Comments

**When to Comment:**
- Section headers for major code blocks: `// --- CACHE HIT ---`, `// --- POLL ENDPOINT ---`, `// --- BACKGROUND ITERATIVE SCAN FUNCTION ---`, `/* File Types Tab */`
- Explanatory notes for non-obvious logic: `// explorer.exe /select,"C:\path\to\file.txt"`, `// Fire-and-forget — scan runs in background`
- JSX comments using `{/* ... */}` syntax
- Occasional inline notes: `// Sort descending by size`, `// Ignore network errors and retry`

**JSDoc/TSDoc:**
- Not used — no JSDoc comments found on any function or file

## Function Design

**Size:** Functions range from compact to very large (the `AnalyzeContent` component in `src/app/analyze/page.js` spans ~480 lines with complex rendering logic)

**Parameters:** Plain parameters (no options objects, no destructured parameter objects in most cases)

**Return Values:**
- API handlers return `NextResponse.json(...)`
- React components return JSX (with early `return null` for guards)
- Utility functions return computed values directly

## Module Design

**Exports:**
- Each module exports exactly one default export (React component or route handler)
- Named exports only appear for `metadata` in `src/app/layout.js`: `export const metadata = { ... }`
- API route files export named `GET`, `POST` functions matching HTTP methods

**Barrel Files:**
- Not used — no `index.js` files

## React Patterns

**Component Types:**
- Server components by default (no `"use client"` directive): `layout.js`, API route handlers
- Client components explicitly marked: `"use client"` at top of `page.js`, `analyze/page.js`

**State Management:**
- `useState` hooks for all component state
- `useEffect` for side effects (data fetching, polling intervals)
- `useCallback` for memoized functions passed as useEffect dependencies
- `useRef` for interval handles and DOM references

**Custom Hooks:**
- Not used — all state logic is inline in components

## CSS Conventions

- CSS Modules: `src/app/page.module.css` (largely unused default from create-next-app)
- Global CSS: `src/app/globals.css` with CSS custom properties for theming
- Inline styles widely used in JSX (especially in `src/app/analyze/page.js` and `src/app/page.js`)
- BEM-like utility classes: `.flex`, `.flex-col`, `.gap-2`, `.mb-4`, `.mt-8`
- Glassmorphism design pattern with CSS custom properties
- CSS animations: `@keyframes fadeIn`, `@keyframes slideUp`

---

*Convention analysis: 2026-06-11*
