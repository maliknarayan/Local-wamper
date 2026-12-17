import { invoke } from "@tauri-apps/api/core";

/** Mirrors of the Rust DTOs in src-tauri/src/commands.rs — keep in sync. */

export type ThemePreference = "dark" | "light" | "system";

export interface AppSettings {
  theme: ThemePreference;
  apachePort: number;
  mariadbPort: number;
}

export interface AppPaths {
  root: string;
  runtimesDir: string;
  projectsDir: string;
  configDir: string;
  downloadsDir: string;
  logsDir: string;
  databaseFile: string;
  backupsDir: string;
  portable: boolean;
}

export interface ServiceStatus {
  /** "running" | "stopped" | "starting" | "error" | "not_installed" */
  state: string;
  version: string | null;
  port: number | null;
}

export interface DashboardSummary {
  apache: ServiceStatus;
  php: ServiceStatus;
  mariadb: ServiceStatus;
  projectCount: number;
  runningSiteCount: number;
  activeDownloadCount: number;
  installedRuntimeCount: number;
  paths: AppPaths;
  appVersion: string;
}

export interface ProjectRecord {
  id: number;
  name: string;
  path: string;
  domain: string | null;
  phpVersion: string | null;
  databaseName: string | null;
  mariadbVersion: string | null;
  status: string;
  createdAt: string;
}

export interface ActivityEntry {
  id: number;
  level: string;
  message: string;
  createdAt: string;
}

export const api = {
  dashboard: () => invoke<DashboardSummary>("get_dashboard_summary"),
  settings: () => invoke<AppSettings>("get_settings"),
  updateSettings: (settings: AppSettings) =>
    invoke<AppSettings>("update_settings", { settings }),
  projects: () => invoke<ProjectRecord[]>("list_projects"),
  activity: (limit = 30) =>
    invoke<ActivityEntry[]>("get_activity", { limit }),
  startAll: () => invoke<string>("start_all"),
  stopAll: () => invoke<string>("stop_all"),
};

/** True when running inside the Tauri webview (vs. a plain browser preview). */
export const isTauri =
  typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
