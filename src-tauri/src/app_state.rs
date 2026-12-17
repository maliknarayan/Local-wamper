//! Shared application state held by Tauri and injected into commands.

use crate::paths::AppPaths;
use rusqlite::Connection;
use std::sync::Mutex;

pub struct AppState {
    pub paths: AppPaths,
    pub db: Mutex<Connection>,
    /// Read by the Phase 2+ process/download managers (uptime, session logs).
    #[allow(dead_code)]
    pub started_at: String,
}

impl AppState {
    pub fn with_activity<F>(&self, f: F)
    where
        F: FnOnce(&Connection) -> Result<(), String>,
    {
        if let Ok(conn) = self.db.lock() {
            if let Err(e) = f(&conn) {
                eprintln!("[wp-local-runtime] activity write failed: {e}");
            }
        }
    }
}
