//! Tauri commands — the frontend's only path to the backend.
//!
//! React never executes shell commands or touches the filesystem directly;
//! everything goes through these typed commands. Phase 1 implements the
//! dashboard/settings/projects/activity surface. Runtime lifecycle commands
//! (download, install, start/stop individual services) arrive in Phases 2–4
//! in dedicated modules (see docs/ARCHITECTURE.md).

use crate::app_state::AppState;
use crate::database;
use crate::paths::AppPaths;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

// ---------------------------------------------------------------------------
// DTOs (mirror src/lib/tauri.ts — keep in sync)
// ---------------------------------------------------------------------------

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ServiceStatus {
    /// "running" | "stopped" | "not_installed" in Phase 1
    /// ("starting"/"installing"/"error" join with the process manager).
    pub state: String,
    pub version: Option<String>,
    pub port: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardSummary {
    pub apache: ServiceStatus,
    pub php: ServiceStatus,
    pub mariadb: ServiceStatus,
    pub project_count: i64,
    pub running_site_count: i64,
    pub active_download_count: i64,
    pub installed_runtime_count: i64,
    pub paths: AppPaths,
    pub app_version: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettingsDto {
    pub theme: String,
    pub apache_port: i64,
    pub mariadb_port: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectRecord {
    pub id: i64,
    pub name: String,
    pub path: String,
    pub domain: Option<String>,
    pub php_version: Option<String>,
    pub database_name: Option<String>,
    pub mariadb_version: Option<String>,
    pub status: String,
    pub created_at: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ActivityEntry {
    pub id: i64,
    pub level: String,
    pub message: String,
    pub created_at: String,
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

fn default_runtime_version(
    state: &State<'_, AppState>,
    kind: &str,
) -> Result<Option<String>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.query_row(
        "SELECT version FROM runtimes WHERE kind = ?1 AND is_default = 1 LIMIT 1",
        params![kind],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .map_err(|e| format!("Failed to query {kind} runtimes: {e}"))
}

use rusqlite::OptionalExtension;

fn count_where(state: &State<'_, AppState>, sql: &str) -> Result<i64, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    conn.query_row(sql, [], |row| row.get::<_, i64>(0))
        .map_err(|e| format!("Count query failed: {e}"))
}

fn service_status(
    state: &State<'_, AppState>,
    kind: &str,
    port: Option<i64>,
) -> Result<ServiceStatus, String> {
    Ok(match default_runtime_version(state, kind)? {
        Some(version) => ServiceStatus {
            state: "stopped".to_string(),
            version: Some(version),
            port,
        },
        None => ServiceStatus {
            state: "not_installed".to_string(),
            version: None,
            port: None,
        },
    })
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

#[tauri::command]
pub fn get_dashboard_summary(state: State<'_, AppState>) -> Result<DashboardSummary, String> {
    let settings = {
        let conn = state.db.lock().map_err(|e| e.to_string())?;
        database::load_settings(&conn)?
    };

    Ok(DashboardSummary {
        apache: service_status(&state, "apache", Some(settings.apache_port))?,
        php: service_status(&state, "php", None)?,
        mariadb: service_status(&state, "mariadb", Some(settings.mariadb_port))?,
        project_count: count_where(&state, "SELECT COUNT(*) FROM projects")?,
        running_site_count: count_where(
            &state,
            "SELECT COUNT(*) FROM projects WHERE status = 'running'",
        )?,
        active_download_count: count_where(
            &state,
            "SELECT COUNT(*) FROM downloads WHERE status IN ('queued','downloading','installing')",
        )?,
        installed_runtime_count: count_where(&state, "SELECT COUNT(*) FROM runtimes")?,
        paths: state.paths.clone(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
    })
}

#[tauri::command]
pub fn get_settings(state: State<'_, AppState>) -> Result<AppSettingsDto, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let s = database::load_settings(&conn)?;
    Ok(AppSettingsDto {
        theme: s.theme,
        apache_port: s.apache_port,
        mariadb_port: s.mariadb_port,
    })
}

#[tauri::command]
pub fn update_settings(
    state: State<'_, AppState>,
    settings: AppSettingsDto,
) -> Result<AppSettingsDto, String> {
    if !matches!(settings.theme.as_str(), "dark" | "light" | "system") {
        return Err(format!("Invalid theme '{}'", settings.theme));
    }
    for (label, port) in [
        ("Apache", settings.apache_port),
        ("MariaDB", settings.mariadb_port),
    ] {
        if !(1..=65535).contains(&port) {
            return Err(format!("{label} port {port} is out of range (1–65535)"));
        }
    }

    let conn = state.db.lock().map_err(|e| e.to_string())?;
    database::set_setting(&conn, "theme", &settings.theme)?;
    database::set_setting(&conn, "apache_port", &settings.apache_port.to_string())?;
    database::set_setting(&conn, "mariadb_port", &settings.mariadb_port.to_string())?;
    database::log_activity(&conn, "info", "Settings updated")?;
    Ok(settings)
}

#[tauri::command]
pub fn list_projects(state: State<'_, AppState>) -> Result<Vec<ProjectRecord>, String> {
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, name, path, domain, php_version, database_name,
                    mariadb_version, status, created_at
             FROM projects ORDER BY created_at DESC",
        )
        .map_err(|e| format!("Failed to prepare project query: {e}"))?;
    let rows = stmt
        .query_map([], |row| {
            Ok(ProjectRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                path: row.get(2)?,
                domain: row.get(3)?,
                php_version: row.get(4)?,
                database_name: row.get(5)?,
                mariadb_version: row.get(6)?,
                status: row.get(7)?,
                created_at: row.get(8)?,
            })
        })
        .map_err(|e| format!("Failed to read projects: {e}"))?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read project row: {e}"))?);
    }
    Ok(out)
}

#[tauri::command]
pub fn get_activity(
    state: State<'_, AppState>,
    limit: Option<i64>,
) -> Result<Vec<ActivityEntry>, String> {
    let limit = limit.unwrap_or(30).clamp(1, 200);
    let conn = state.db.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, level, message, created_at FROM activity_log
             ORDER BY id DESC LIMIT ?1",
        )
        .map_err(|e| format!("Failed to prepare activity query: {e}"))?;
    let rows = stmt
        .query_map(params![limit], |row| {
            Ok(ActivityEntry {
                id: row.get(0)?,
                level: row.get(1)?,
                message: row.get(2)?,
                created_at: row.get(3)?,
            })
        })
        .map_err(|e| format!("Failed to read activity: {e}"))?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| format!("Failed to read activity row: {e}"))?);
    }
    Ok(out)
}

/// Phase 1: there is no process manager yet, so Start All cannot lie —
/// it reports exactly what is missing. Phase 3/4 replace this body with
/// real Apache/PHP-CGI/MariaDB launches via the process manager.
#[tauri::command]
pub fn start_all(state: State<'_, AppState>) -> Result<String, String> {
    let installed = count_where(&state, "SELECT COUNT(*) FROM runtimes")?;
    let msg = if installed == 0 {
        "Nothing to start yet: no runtimes are installed. \
         Download PHP, Apache and MariaDB from the Runtime Manager (Phases 2–4)."
            .to_string()
    } else {
        "Runtimes are installed, but service lifecycle management ships in \
         Phases 3–4. No processes were started."
            .to_string()
    };
    state.with_activity(|c| database::log_activity(c, "warn", &msg));
    Err(msg)
}

#[tauri::command]
pub fn stop_all(state: State<'_, AppState>) -> Result<String, String> {
    let msg = "No services are running.".to_string();
    state.with_activity(|c| database::log_activity(c, "info", &msg));
    Ok(msg)
}
