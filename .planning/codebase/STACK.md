# Technology Stack

**Analysis Date:** 2026-06-11

## Languages

**Primary:**
- JavaScript (ES2022+) — All application code uses plain JavaScript; no TypeScript. Files use `.js` extension throughout.

**Secondary:**
- CSS3 — Custom styles in `src/app/globals.css` and `src/app/page.module.css` with CSS custom properties (variables)
- HTML — JSX rendered via React

## Runtime

**Environment:**
- Node.js (version managed via `.nvmrc` not detected; uses `cross-env` to set `NODE_OPTIONS=--max-old-space-size=8192` for memory)
- Package Manager: npm (lockfile: `package-lock.json` present)
- Platform target: Windows primary (with some cross-platform fallbacks)

## Frameworks

**Core:**
| Framework | Version | Purpose |
|-----------|---------|---------|
| Next.js | 16.2.7 | Full-stack React framework with App Router. Configured for standalone output. |
| React | 19.2.4 | UI component library for client-side interactivity |
| React DOM | 19.2.4 | DOM rendering for React components |

**Desktop Shell:**
| Framework | Version | Purpose |
|-----------|---------|---------|
| Electron | 42.3.3 | Desktop wrapper providing frameless window (`main.js`). Launched via `concurrently` + `wait-on`. |

**Testing:**
- Not detected — No test runner, no test files, no test configuration found anywhere in the project.

**Build/Dev:**
| Tool | Version | Purpose |
|------|---------|---------|
| cross-env | ^10.1.0 | Cross-platform environment variable setting (NODE_OPTIONS) |
| concurrently | ^10.0.3 | Run Next.js dev server + Electron concurrently |
| wait-on | ^9.0.10 | Wait for localhost:3000 before launching Electron |
| electron-builder | ^26.15.2 | Package Electron app for distribution |
| styled-jsx | 5.1.6 | Bundled with Next.js for CSS-in-JS support |

## Key Dependencies

**Critical:**
| Package | Version | Why It Matters |
|---------|---------|---------------|
| `next` | 16.2.7 | Core framework — powers all routing, API routes, and server components |
| `react` / `react-dom` | 19.2.4 | Foundation for all UI components across 2 client pages |
| `electron` | 42.3.3 | Desktop shell — provides frameless window and OS integration |

**Infrastructure:**
| Package | Version | Purpose |
|---------|---------|---------|
| `fdir` | ^6.5.0 | Fast directory crawling library (declared but unused in current code paths — scanner uses raw `fs.readdir`) |
| `p-limit` | ^7.3.0 | Concurrency control (declared but unused in current code paths — scanner implements its own concurrency via `activeReaddirs`/`activeStats` counters) |

## Configuration

**Environment:**
- No `.env` files exist in the project
- No environment variable configuration detected
- Build-time memory is configured via `cross-env NODE_OPTIONS="--max-old-space-size=8192"`

**Build:**
| File | Purpose |
|------|---------|
| `next.config.mjs` | Next.js configuration — sets `output: 'standalone'` |
| `jsconfig.json` | Path alias `@/*` mapped to `./src/*` |
| `package.json` | Scripts, dependencies, Electron entry (`"main": "main.js"`) |

## Platform Requirements

**Development:**
- Node.js (any modern LTS)
- npm
- Windows (primary target; Electron desktop app)
- 8GB+ RAM recommended (Node heap set to 8GB)

**Production:**
- Windows OS (Electron desktop app)
- Standalone Next.js build (output in `.next/standalone/`)
- Electron packaged via electron-builder (Windows installer target)

## Scripts

| Script | Command | Purpose |
|--------|---------|---------|
| `dev` | `cross-env NODE_OPTIONS="--max-old-space-size=8192" next dev` | Start Next.js dev server |
| `build` | `cross-env NODE_OPTIONS="--max-old-space-size=8192" next build` | Production build |
| `start` | `next start` | Start production server |
| `lint` | `next lint` | Run Next.js linter |
| `dev:electron` | `concurrently "npm run dev" "wait-on http://localhost:3000 && electron ."` | Dev mode with Electron shell |
| `build:electron` | `npm run build && electron-builder` | Build + package for Electron distribution |

## Missing Infrastructure

- **Testing:** No test framework, no test files, no test configuration
- **Linting:** No ESLint, Prettier, or Biome configuration files detected
- **TypeScript:** Not used; no `tsconfig.json`
- **CI/CD:** No pipeline configuration found (no GitHub Actions, no `.circleci`, etc.)
- **Husky / Git hooks:** None detected

---

*Stack analysis: 2026-06-11*
