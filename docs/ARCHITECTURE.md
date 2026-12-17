# WP Local Runtime — Architecture

## Principles

1. **Portable-first.** All state lives under one resolved data root. The
   executable may be copied anywhere; nothing is written to Program Files,
   the registry (beyond standard uninstall metadata if an installer is ever
   used), or global locations. Normal operation needs no admin rights.
2. **Runtimes are discovered, not bundled.** A catalogue system fetches
   release metadata from official sources at runtime. No version lists, no
   download URLs are hardcoded per version.
3. **Rust owns the machine.** React never runs shell commands, touches the
   filesystem, or spawns processes. Typed Tauri commands are the only bridge.
4. **Fail honestly.** Unfinished phases report exactly what is missing
   (e.g. Start All before any runtime exists) instead of faking success.
5. **Never overwrite user data.** Generated config lives separately from
   user-managed config; existing `php.ini`/Apache files are preserved;
   runtime installs are atomic (temp dir → validate → atomic move).

## Layers

```
┌─────────────────────────────────────────────────────────────┐
│ React UI (src/)                                              │
│  App shell · sidebar · pages · TanStack Query cache          │
│  src/lib/tauri.ts  ← typed mirrors of Rust DTOs              │
└──────────────▲───────────────────────────────┬──────────────┘
        invoke │ (typed commands)              │ events (Phase 2+:
               │                                │  download progress)
┌──────────────┴───────────────────────────────▼──────────────┐
│ Rust backend (src-tauri/src/)                                │
│  commands.rs   dashboard / settings / projects / activity    │
│  app_state.rs  AppState { paths, Mutex<Connection>, ... }    │
│  paths.rs      portable root resolution + layout             │
│  database.rs   SQLite schema + settings/activity access      │
│  (Phases 2–6) runtime_catalog/ download/ archive/ php/       │
│               apache/ mariadb/ projects/ wordpress/          │
│               virtual_hosts/ process_manager/ diagnostics/   │
│               logging/ security/                             │
└──────────────┬───────────────────────────────────────────────┘
               │
┌──────────────▼───────────────────────────────────────────────┐
│ Data root (portable)                                         │
│  runtimes/{apache,php,mariadb}/<version>/                    │
│  projects/  config/  downloads/  logs/                       │
│  database/application.sqlite   backups/                      │
└──────────────────────────────────────────────────────────────┘
```

## Data-root resolution (`paths.rs`)

1. `WP_LOCAL_RUNTIME_HOME` env var (dev/tests/explicit override)
2. Executable directory if a write-probe succeeds → **portable mode**
3. `%LOCALAPPDATA%\WP Local Runtime`

## SQLite schema (Phase 1)

| Table | Purpose |
|---|---|
| `settings` | key/value preferences (theme, ports). Seeded, never clobbered. |
| `runtimes` | installed Apache/PHP/MariaDB versions, path, source URL, SHA256, thread safety, default flag. `UNIQUE(kind, version)`. |
| `downloads` | download history/state for the Phase 2 engine (progress, retry, errors). |
| `projects` | WordPress projects: path, domain, PHP/MariaDB versions, DB name, status. |
| `activity_log` | timestamped application events shown on Dashboard/Logs. |

**Passwords never enter SQLite.** MariaDB root passwords and per-project DB
credentials will use Windows Credential Manager (DPAPI-backed) in Phase 4,
referenced by a key name stored in SQLite.

## Runtime catalogue design (Phase 2, designed now)

Extensible provider trait; each provider yields catalogue entries:

```rust
struct CatalogueEntry {
    product: String,            // "php" | "apache" | "mariadb"
    version: String,
    release_date: Option<String>,
    os: String, arch: String,   // "windows" / "x64"
    thread_safety: Option<String>, // PHP TS/NTS
    url: String, size: Option<u64>,
    sha256: Option<String>,
    info_url: String,           // official release page
    file_format: String,        // zip / msi / tar.gz …
}
```

Providers:
- **PHP:** parse `https://windows.php.net/download/` (official Windows builds;
  TS + NTS x64 zips, SHA256 from the `.sha256` sidecar / release hashes).
- **Apache:** Apache Lounge (`https://www.apachelounge.com/download/`) —
  the standard ready-to-run Windows binaries. Provider base URL is
  configurable; Apache upstream source tarballs are **never** presented as
  runnable binaries.
- **MariaDB:** `https://mariadb.org/download/` archive metadata (zip builds;
  MSI installers are downloaded but never silently executed — portable zip
  preferred so installs stay user-owned).

Download engine (Phase 2): resumable `reqwest` streaming with byte-range
resume, progress events, SHA256 verification, archive extraction into a
temp dir, runtime validation (`php.exe -v`, `httpd.exe -v`,
`mysqld --version`), then atomic move into `runtimes/<kind>/<version>/`.
Any failure rolls back (temp dir deleted, nothing marked installed).

## Process management (Phases 3–4, designed now)

`process_manager` owns child handles + PIDs per service. Commands return
typed errors (port conflict names the PID/process; missing DLL names the
file). Apache runs PHP via FastCGI: a dedicated `php-cgi.exe -b <port>`
per active PHP version, wired through `mod_proxy_fcgi` — switching PHP
versions restarts only the FastCGI process, never Apache. MariaDB runs as
a user process (`mysqld --defaults-file=…`) with an isolated data dir per
major version; never a Windows service, never admin.

## Security invariants

- Argument arrays for every child process; no shell concatenation.
- All user paths validated (no traversal outside the data root/projects).
- Hosts-file edits: admin elevation requested only for that step, with a
  plain-language explanation and manual instructions fallback.
- Checksums verified when available; unverifiable downloads are flagged to
  the user, never silently trusted. Executables are never auto-run.
- DB deletion requires explicit confirmation; project removal unregisters
  without deleting files.

## Windows-specific dependencies

| Dependency | Why | Fallback |
|---|---|---|
| WebView2 Runtime | Tauri 2 webview | Bootstrapper note in README; preinstalled on Win10/11 since 2022 |
| MSVC v143 + Windows SDK (build-time) | Rust `x86_64-pc-windows-msvc` linking | VS 2022 Build Tools |
| `rusqlite/bundled` | Static SQLite — no DLL to ship | — |
| Credential Manager (Phase 4) | DPAPI password storage | `windows` crate `WinCred` |
| Hosts file (Phase 5) | `.local` name resolution | Manual instructions in UI |

## Frontend notes

- State-based page navigation for Phase 1 (no router dependency); pages are
  small components under `src/pages/`, shell in `src/App.tsx`.
- TanStack Query keys: `dashboard`, `settings`, `projects`, `activity`.
- Theming: Tailwind 4 CSS-variable tokens (`src/index.css`), `.dark` class;
  persisted preference lives in SQLite (`settings.theme`), with a
  `localStorage` mirror only to avoid first-paint flash.
- shadcn/ui components are vendored (button/card/badge) in the same style —
  add more via the standard shadcn pattern as phases need them.
