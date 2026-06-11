# Testing Patterns

**Analysis Date:** 2026-06-11

## Test Framework

**Runner:**
- Not detected — no test runner configured
- No `jest.config.*`, `vitest.config.*`, or `mocha` config files exist
- No test scripts defined in `package.json`

**Assertion Library:**
- Not detected

**Run Commands:**
```bash
# No test command available. The only scripts in package.json are:
npm run dev       # Start development server
npm run build     # Production build
npm run start     # Start production server
npm run lint      # Lint with next lint
```

## Test File Organization

**Location:**
- No test files or test directories exist in the project source
- No `.test.js`, `.spec.js`, or `__tests__` directories found in `src/`
- The `.gitignore` references `/coverage` suggesting possible future testing but no coverage configuration exists

**Naming:**
- N/A — no test files found

## Test Structure

**Suite Organization:**
- No test suites exist

## Mocking

**Framework:**
- No mocking framework detected

**Patterns:**
- No mocking patterns exist

**What to Mock:**
- N/A — no tests exist

**What NOT to Mock:**
- N/A — no tests exist

## Fixtures and Factories

**Test Data:**
- No test fixtures or factories exist
- No `fixtures/`, `mocks/`, or `__fixtures__` directories

**Location:**
- Not applicable

## Coverage

**Requirements:**
- No coverage requirements defined
- No coverage configuration
- The `/coverage` entry in `.gitignore` suggests awareness of coverage tooling but nothing implemented

**View Coverage:**
```bash
# No command available — no coverage tool configured
```

## Test Types

**Unit Tests:**
- Not present — no unit tests exist

**Integration Tests:**
- Not present — no integration tests exist

**E2E Tests:**
- Not present — no E2E tests exist

## Common Patterns

**Async Testing:**
- Not applicable — no test patterns established

**Error Testing:**
- Not applicable — no test patterns established

## Testing Gaps & Recommendations

### Critical Gaps

1. **No test infrastructure** — The project has zero testing setup. No test runner, no assertion library, no test configuration.

2. **Large components untestable** — `src/app/analyze/page.js` (489 lines) bundles data fetching, polling, multiple UI tabs, modals, and state management without any test coverage. The complexity makes it risky to refactor without tests.

3. **Background scanner not tested** — `src/app/api/scan/route.js` (345 lines) contains complex concurrent directory traversal logic with queuing (`dirQueue`, `statQueue`), caching, polling architecture, and exclusion rules. This is the core business logic with zero tests.

4. **Shared mutable state** — The scanner uses `globalThis.__scanJobs` for in-process job tracking. This global mutable state pattern is hard to test in isolation.

### Patterns That Should Guide Test Design

**API Routes** — Each API route (`/api/disks`, `/api/scan`, `/api/scan/type`, `/api/explorer`) follows a simple request/response pattern:
- Validate input → return 400 if invalid
- Execute logic → return 200 with result
- Catch errors → return 500 with error message

**Client Components** — Both page components follow a pattern of:
- Fetch data in `useEffect`
- Track `loading`, `data`, `error` state
- Conditionally render loading/error/data states

### Recommended Test Setup

```bash
# Add test dependencies
npm install --save-dev vitest @testing-library/react @testing-library/jest-dom

# Add test script to package.json
# "test": "vitest run",
# "test:watch": "vitest"
```

**Proposed test file locations:**
```
src/
├── __tests__/
│   ├── api/
│   │   ├── disks.test.js       # Test disk listing API
│   │   ├── scan.test.js        # Test scan start/poll API
│   │   └── explorer.test.js    # Test explorer open API
│   ├── components/
│   │   ├── AnalyzePage.test.js # Test analyze component rendering
│   │   └── Home.test.js        # Test home page rendering
│   └── utils/
│       └── formatBytes.test.js # Test bytes formatting utility
```

---

*Testing analysis: 2026-06-11*
