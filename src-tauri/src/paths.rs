//! Portable-first path resolution.
//!
//! Resolution order for the application data root:
//! 1. `WP_LOCAL_RUNTIME_HOME` environment variable (explicit override, dev/tests)
//! 2. The executable's directory, **if writable** (true portable mode)
//! 3. `%LOCALAPPDATA%\WP Local Runtime` (e.g. installed under Program Files)
//!
//! No path is ever hardcoded. All sub-directories are derived from the root.

use serde::Serialize;
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppPaths {
    pub root: PathBuf,
    pub runtimes_dir: PathBuf,
    pub projects_dir: PathBuf,
    pub config_dir: PathBuf,
    pub downloads_dir: PathBuf,
    pub logs_dir: PathBuf,
    pub database_file: PathBuf,
    pub backups_dir: PathBuf,
    /// True when the root is the executable directory (portable mode).
    pub portable: bool,
}

impl AppPaths {
    pub fn from_root(root: PathBuf, portable: bool) -> Self {
        let database_dir = root.join("database");
        Self {
            database_file: database_dir.join("application.sqlite"),
            runtimes_dir: root.join("runtimes"),
            projects_dir: root.join("projects"),
            config_dir: root.join("config"),
            downloads_dir: root.join("downloads"),
            logs_dir: root.join("logs"),
            backups_dir: root.join("backups"),
            root,
            portable,
        }
    }

    /// Create every directory of the portable layout. Idempotent.
    pub fn ensure_all(&self) -> Result<(), String> {
        let dirs: Vec<PathBuf> = vec![
            self.runtimes_dir.clone(),
            self.runtimes_dir.join("apache"),
            self.runtimes_dir.join("php"),
            self.runtimes_dir.join("mariadb"),
            self.projects_dir.clone(),
            self.config_dir.clone(),
            self.config_dir.join("apache"),
            self.config_dir.join("php"),
            self.config_dir.join("mariadb"),
            self.config_dir.join("projects"),
            self.downloads_dir.clone(),
            self.logs_dir.clone(),
            self.database_file
                .parent()
                .map(|p| p.to_path_buf())
                .unwrap_or_default(),
            self.backups_dir.clone(),
        ];
        for dir in dirs {
            fs::create_dir_all(&dir)
                .map_err(|e| format!("Failed to create {}: {e}", dir.display()))?;
        }
        Ok(())
    }

    /// Used by the Phase 2+ runtime installer; exercised by tests meanwhile.
    #[allow(dead_code)]
    pub fn runtime_kind_dir(&self, kind: &str) -> PathBuf {
        self.runtimes_dir.join(kind)
    }
}

/// Probe writability without leaving residue.
fn is_writable(dir: &Path) -> bool {
    let probe = dir.join(".wp-local-runtime-write-test");
    match fs::write(&probe, b"ok") {
        Ok(()) => {
            let _ = fs::remove_file(&probe);
            true
        }
        Err(_) => false,
    }
}

/// Resolve the application root per the order documented at the top.
pub fn resolve_app_root() -> AppPaths {
    if let Ok(override_dir) = std::env::var("WP_LOCAL_RUNTIME_HOME") {
        let root = override_dir.trim();
        if !root.is_empty() {
            return AppPaths::from_root(PathBuf::from(root), false);
        }
    }

    if let Ok(exe) = std::env::current_exe() {
        if let Some(exe_dir) = exe.parent() {
            if is_writable(exe_dir) {
                return AppPaths::from_root(exe_dir.to_path_buf(), true);
            }
        }
    }

    let local = std::env::var_os("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    AppPaths::from_root(local.join("WP Local Runtime"), false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn from_root_derives_the_portable_layout() {
        let p = AppPaths::from_root(PathBuf::from("C:/WP-Local-Runtime"), true);
        assert!(p.runtimes_dir.ends_with("runtimes"));
        assert!(p.runtime_kind_dir("php").ends_with("php"));
        assert_eq!(
            p.database_file,
            PathBuf::from("C:/WP-Local-Runtime/database/application.sqlite")
        );
        assert!(p.portable);
    }

    #[test]
    fn ensure_all_creates_the_layout() {
        let dir = std::env::temp_dir().join(format!(
            "wp-local-runtime-test-{}",
            std::process::id()
        ));
        let p = AppPaths::from_root(dir.clone(), true);
        p.ensure_all().expect("layout creation must succeed");
        for sub in [
            "runtimes/apache",
            "runtimes/php",
            "runtimes/mariadb",
            "projects",
            "config/apache",
            "config/php",
            "config/mariadb",
            "config/projects",
            "downloads",
            "logs",
            "database",
            "backups",
        ] {
            assert!(dir.join(sub).is_dir(), "missing {sub}");
        }
        let _ = fs::remove_dir_all(&dir);
    }

    #[test]
    fn writable_probe_detects_missing_dir() {
        assert!(!is_writable(&PathBuf::from("Z:/definitely/does/not/exist")));
    }
}
