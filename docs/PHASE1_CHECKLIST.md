# Phase 1 — Foundation: checklist & status

## Done in Phase 1

- [x] Inspect workspace (empty dir) and toolchain (Node 24, Rust 1.97 MSVC,
      WebView2 present, VS tooling present — see verification notes in README)
- [x] Propose architecture (`docs/ARCHITECTURE.md`)
- [x] Development checklist (this file)
- [x] Identify Windows-specific dependencies (WebView2, MSVC build tools,
      bundled SQLite, Credential Manager + hosts file planned for later phases)
- [x] Initialize Tauri 2 + React 19 + TypeScript + Vite project (hand-scaffolded
      for full control; no interactive wizard)
- [x] Tailwind CSS 4 + shadcn-style components (button/card/badge) + Lucide icons
- [x] Application shell: sidebar navigation (Dashboard, Projects, Runtime
      Manager, Apache, PHP, MariaDB, Downloads, Logs, Settings), dark/light theme
- [x] Dashboard populated from real backend state: service status cards
      (installed version / not-installed), project/download/runtime counts,
      recent activity, data-directory panel, Start All / Stop All with honest
      Phase 1 behaviour (reports what is missing; never fakes success)
- [x] SQLite integration (rusqlite `bundled`): schema for settings, runtimes,
      downloads, projects, activity_log; WAL mode; seeded defaults
- [x] Settings page persisted to SQLite: theme, Apache port, MariaDB port
      (validated 1–65535); port edits reflect on the dashboard
- [x] Portable path resolution (env override → exe dir if writable →
      %LOCALAPPDATA%) + full directory layout creation at startup
- [x] Logs page reading the real `activity_log`; Projects page reading the
      real `projects` table (empty state until Phase 5)
- [x] Rust unit tests: path layout, directory creation, write probe, settings
      round-trip + non-clobbering re-init
- [x] CI-equivalent verification: `tsc`, `vite build`, `cargo test`,
      Tauri release build; smoke-launched release exe and confirmed it creates
      the portable layout + `application.sqlite` beside itself
- [x] App icon set generated (png/ico/icns), README + architecture docs

## Deliberately deferred (by phase plan — not Phase 1 scope)

| Phase | Items |
|---|---|
| 2 | Runtime catalogue providers (PHP/Apache Lounge/MariaDB), download engine (resume, SHA256, progress events), archive extraction + validation, PHP install + CLI test, extension detection/php.ini generation |
| 3 | Apache install/lifecycle/config validation, PHP FastCGI via `proxy_fcgi`, port-conflict detection, local PHP test site |
| 4 | MariaDB install/init/lifecycle, isolated data dirs, DB create/drop/list, backup/restore, Credential Manager passwords |
| 5 | WordPress project manager + wizard, `latest.zip` download, wp-config generation, Apache vhosts, hosts-file flow with elevation prompt |
| 6 | Diagnostics page, app backup/restore, security hardening pass, clean-Windows test |

## Known limitations to revisit

- **VS 2019 vs 2022:** this machine has VS 2019 BuildTools (MSVC 14.29) +
  Windows SDK 10.0.19041. Tauri 2 recommends VS 2022; if any crate fails to
  link under 14.29, install VS 2022 Build Tools — no code change needed.
- **Custom data directory in UI** is display-only in Phase 1 (env override
  works today); the folder-picker setting lands with Phase 6 settings work.
- **Start All / Stop All** are placeholders with truthful messaging until the
  process manager (Phases 3–4). They log to `activity_log` and surface errors.
- **NSIS installer** disabled (`bundle.active: false`) — portable exe copy is
  the distribution model; revisit if an installer is wanted.
- State-based navigation (no react-router) keeps Phase 1 lean; revisit if
  deep-linking is ever needed (desktop app — likely never).
