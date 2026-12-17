//! WP Local Runtime — Tauri entry point.
//!
//! Phase 1 foundation: portable path resolution, SQLite state, dashboard and
//! settings commands. Runtime/process modules slot in next to `commands`
//! (see docs/ARCHITECTURE.md for the planned module map).

mod app_state;
mod commands;
mod database;
mod paths;

use app_state::AppState;
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let paths = paths::resolve_app_root();
    if let Err(e) = paths.ensure_all() {
        eprintln!("[wp-local-runtime] fatal: {e}");
        std::process::exit(1);
    }

    let conn = match database::init(&paths.database_file) {
        Ok(c) => c,
        Err(e) => {
            eprintln!("[wp-local-runtime] fatal: {e}");
            std::process::exit(1);
        }
    };

    let started_at = chrono::Utc::now().to_rfc3339();
    if let Err(e) = database::log_activity(
        &conn,
        "info",
        &format!(
            "WP Local Runtime {} started ({})",
            env!("CARGO_PKG_VERSION"),
            if paths.portable { "portable mode" } else { "profile mode" }
        ),
    ) {
        eprintln!("[wp-local-runtime] warning: {e}");
    }

    let state = AppState {
        paths,
        db: Mutex::new(conn),
        started_at,
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(state)
        .setup(|app| {
            // Log the resolved root once so support users can find their data.
            if let Some(s) = app.try_state::<AppState>() {
                eprintln!("[wp-local-runtime] data directory: {}", s.paths.root.display());
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_dashboard_summary,
            commands::get_settings,
            commands::update_settings,
            commands::list_projects,
            commands::get_activity,
            commands::start_all,
            commands::stop_all,
        ])
        .run(tauri::generate_context!())
        .expect("error while running WP Local Runtime");
}
