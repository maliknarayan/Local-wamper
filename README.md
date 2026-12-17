# WP Local Runtime

A lightweight, **portable** WAMP-like environment manager for local WordPress
development on Windows 10/11 (x64). Download, install, manage and switch
between multiple versions of Apache, PHP and MariaDB — on demand, side by
side, with no administrator privileges and no global installs.

> **Status: Phase 1 (Foundation) complete.** The application shell, dashboard,
> SQLite state and settings are functional. Runtime download/install and
> service lifecycle arrive in Phases 2–4 — see
> [docs/PHASE1_CHECKLIST.md](docs/PHASE1_CHECKLIST.md) for what is done,
> pending, and deliberately deferred.

## Why

XAMPP/WAMP bundles freeze specific versions. WP Local Runtime instead treats
runtimes like a package manager: a **runtime catalogue** discovers new
PHP/Apache/MariaDB releases from official sources at runtime, downloads them
with checksum verification, and installs each version in isolation under a
portable directory layout.

## Portable model

Copy the folder anywhere (USB stick, `C:\tools\wp-local-runtime`, …) and run:

```
WP-Local-Runtime/
├── WP-Local-Runtime.exe
├── runtimes/     apache/ php/ mariadb/   (one folder per version)
├── projects/     your WordPress sites
├── config/       apache/ php/ mariadb/ projects/
├── downloads/    verified download cache
├── logs/
├── database/     application.sqlite
└── backups/
```

Data-root resolution (never hardcoded): `WP_LOCAL_RUNTIME_HOME` env var →
executable directory if writable (**portable mode**) → `%LOCALAPPDATA%\WP
Local Runtime` (e.g. when installed under Program Files).

## Prerequisites (development)

| Requirement | Notes |
|---|---|
| Windows 10/11 x64 | WebView2 runtime (preinstalled on current Windows) |
| Node.js 18+ | Frontend build |
| Rust (MSVC toolchain) | `rustup default stable-x86_64-pc-windows-msvc` |
| Visual Studio Build Tools 2022 | "Desktop development with C++" workload (MSVC v143 + Windows SDK). VS 2019 may link simple builds; 2022 is the supported target. |
| `cargo tauri` | or use `npx tauri …` via npm (already a dev dependency) |

## Run / build

```powershell
npm install
npm run tauri dev     # development (Vite on :5173 + Rust backend)
npm run tauri build   # release build → src-tauri/target/release/*.exe
```

The release `.exe` **is** the portable application: bundling is disabled in
`tauri.conf.json` (`bundle.active: false`) because distribution is "copy the
folder". An optional NSIS installer can be enabled later without changing
the portable data model.

Verify without the GUI:

```powershell
npm run build                       # tsc + vite
cargo test --manifest-path src-tauri/Cargo.toml
```

## Technology

- **Shell:** Tauri 2 (Rust backend owns all processes, files and downloads)
- **Frontend:** React 19 + TypeScript + Vite + Tailwind CSS 4, shadcn/ui-style
  components, Lucide icons, TanStack Query
- **Storage:** SQLite via rusqlite with the `bundled` feature (no
  `sqlite3.dll` — keeps the single-exe portable model)
- **Security rules:** safe process APIs with argument arrays (never shell
  string concatenation), path-traversal validation, passwords never in
  SQLite (Windows Credential Manager / DPAPI from Phase 4), checksum
  verification before any runtime is marked installed

## Roadmap

| Phase | Scope | Status |
|---|---|---|
| 1 | Tauri shell, layout, dashboard, SQLite, settings | ✅ done |
| 2 | Runtime catalogue, PHP discovery/download/install, CLI tests | ⏳ next |
| 3 | Apache download/lifecycle, PHP FastCGI (`proxy_fcgi`), test site | ⏳ |
| 4 | MariaDB download/init/lifecycle, databases, backup/restore | ⏳ |
| 5 | WordPress projects, wizard, virtual hosts, local domains | ⏳ |
| 6 | Diagnostics, backup/restore, hardening, portable release | ⏳ |

Architecture and module plan: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
