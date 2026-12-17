//! SQLite storage for application metadata.
//!
//! Tables: `settings`, `runtimes`, `downloads`, `projects`, `activity_log`.
//! Passwords are NEVER stored here — MariaDB credentials will go to Windows
//! Credential Manager / DPAPI in Phase 4 (see docs/ARCHITECTURE.md).

use rusqlite::{params, Connection, OptionalExtension};
use std::path::Path;

/// Bumped when SCHEMA changes; Phase 6 migration runner reads this.
#[allow(dead_code)]
pub const SCHEMA_VERSION: i64 = 1;

#[derive(Debug, Clone)]
pub struct Settings {
    pub theme: String,
    pub apache_port: i64,
    pub mariadb_port: i64,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            theme: "system".to_string(),
            apache_port: 80,
            mariadb_port: 3306,
        }
    }
}

pub fn init(db_path: &Path) -> Result<Connection, String> {
    let conn = Connection::open(db_path)
        .map_err(|e| format!("Failed to open database {}: {e}", db_path.display()))?;
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;",
    )
    .map_err(|e| format!("Failed to configure database: {e}"))?;

    conn.execute_batch(SCHEMA)
        .map_err(|e| format!("Failed to create schema: {e}"))?;

    // Seed defaults (INSERT OR IGNORE keeps user values on later launches).
    let defaults: &[(&str, &str)] = &[
        ("theme", "system"),
        ("apache_port", "80"),
        ("mariadb_port", "3306"),
    ];
    for (k, v) in defaults {
        conn.execute(
            "INSERT OR IGNORE INTO settings (key, value) VALUES (?1, ?2)",
            params![k, v],
        )
        .map_err(|e| format!("Failed to seed setting '{k}': {e}"))?;
    }
    Ok(conn)
}

const SCHEMA: &str = "
CREATE TABLE IF NOT EXISTS settings (
    key        TEXT PRIMARY KEY,
    value      TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS runtimes (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    kind             TEXT NOT NULL CHECK (kind IN ('apache', 'php', 'mariadb')),
    version          TEXT NOT NULL,
    path             TEXT NOT NULL,
    source_url       TEXT,
    checksum_sha256  TEXT,
    thread_safety    TEXT,
    is_default       INTEGER NOT NULL DEFAULT 0,
    installed_at     TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (kind, version)
);

CREATE TABLE IF NOT EXISTS downloads (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    kind            TEXT NOT NULL,
    version         TEXT NOT NULL,
    url             TEXT NOT NULL,
    dest_path       TEXT NOT NULL,
    status          TEXT NOT NULL DEFAULT 'queued',
    bytes_total     INTEGER,
    bytes_downloaded INTEGER NOT NULL DEFAULT 0,
    error           TEXT,
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS projects (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT NOT NULL,
    path            TEXT NOT NULL,
    domain          TEXT UNIQUE,
    php_version     TEXT,
    database_name   TEXT,
    mariadb_version TEXT,
    status          TEXT NOT NULL DEFAULT 'stopped',
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS activity_log (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    level      TEXT NOT NULL DEFAULT 'info',
    message    TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
";

pub fn get_setting(conn: &Connection, key: &str) -> Result<Option<String>, String> {
    conn.query_row(
        "SELECT value FROM settings WHERE key = ?1",
        params![key],
        |row| row.get::<_, String>(0),
    )
    .optional()
    .map_err(|e| format!("Failed to read setting '{key}': {e}"))
}

pub fn set_setting(conn: &Connection, key: &str, value: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, datetime('now'))
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')",
        params![key, value],
    )
    .map_err(|e| format!("Failed to write setting '{key}': {e}"))?;
    Ok(())
}

pub fn load_settings(conn: &Connection) -> Result<Settings, String> {
    let d = Settings::default();
    Ok(Settings {
        theme: get_setting(conn, "theme")?.unwrap_or(d.theme),
        apache_port: get_setting(conn, "apache_port")?
            .and_then(|v| v.parse().ok())
            .unwrap_or(d.apache_port),
        mariadb_port: get_setting(conn, "mariadb_port")?
            .and_then(|v| v.parse().ok())
            .unwrap_or(d.mariadb_port),
    })
}

pub fn log_activity(conn: &Connection, level: &str, message: &str) -> Result<(), String> {
    conn.execute(
        "INSERT INTO activity_log (level, message) VALUES (?1, ?2)",
        params![level, message],
    )
    .map_err(|e| format!("Failed to log activity: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_conn() -> (Connection, std::path::PathBuf) {
        let path = std::env::temp_dir().join(format!(
            "wp-local-runtime-db-test-{}.sqlite",
            std::process::id()
        ));
        let _ = std::fs::remove_file(&path);
        (init(&path).expect("init"), path)
    }

    #[test]
    fn settings_round_trip_and_defaults() {
        let (conn, path) = temp_conn();
        let s = load_settings(&conn).unwrap();
        assert_eq!(s.apache_port, 80);
        assert_eq!(s.mariadb_port, 3306);

        set_setting(&conn, "apache_port", "8080").unwrap();
        set_setting(&conn, "theme", "dark").unwrap();
        let s2 = load_settings(&conn).unwrap();
        assert_eq!(s2.apache_port, 8080);
        assert_eq!(s2.theme, "dark");

        // Re-init must not clobber user values.
        drop(conn);
        let conn2 = init(&path).unwrap();
        assert_eq!(load_settings(&conn2).unwrap().apache_port, 8080);
        let _ = std::fs::remove_file(&path);
    }
}
