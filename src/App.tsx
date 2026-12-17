import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Database,
  DownloadCloud,
  FileSearch,
  FolderOpen,
  Globe,
  LayoutDashboard,
  Package,
  ScrollText,
  Server,
  Settings,
  Wrench,
} from "lucide-react";
import { api, isTauri, type ThemePreference } from "@/lib/tauri";
import { cn } from "@/lib/utils";
import { DashboardPage } from "@/pages/DashboardPage";
import { FutureModulePage, ProjectsPage } from "@/pages/PlaceholderPages";
import { SettingsPage } from "@/pages/SettingsPage";

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "projects", label: "Projects", icon: FolderOpen },
  { id: "runtimes", label: "Runtime Manager", icon: Package },
  { id: "apache", label: "Apache", icon: Server },
  { id: "php", label: "PHP", icon: Globe },
  { id: "mariadb", label: "MariaDB", icon: Database },
  { id: "downloads", label: "Downloads", icon: DownloadCloud },
  { id: "logs", label: "Logs", icon: ScrollText },
  { id: "settings", label: "Settings", icon: Settings },
] as const;

type PageId = (typeof NAV)[number]["id"];

function applyTheme(pref: ThemePreference) {
  const dark =
    pref === "dark" ||
    (pref === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  try {
    localStorage.setItem("wp-theme", dark ? "dark" : "light");
  } catch {
    /* storage unavailable — theme still applies for this session */
  }
}

export default function App() {
  const [page, setPage] = useState<PageId>("dashboard");
  const queryClient = useQueryClient();

  const settings = useQuery({
    queryKey: ["settings"],
    queryFn: api.settings,
    enabled: isTauri,
  });

  // Keep the persisted theme authoritative once the backend answers.
  useEffect(() => {
    if (settings.data) applyTheme(settings.data.theme);
  }, [settings.data]);

  // Refresh dashboard/activity when returning to the dashboard.
  useEffect(() => {
    if (page === "dashboard") {
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      queryClient.invalidateQueries({ queryKey: ["activity"] });
    }
  }, [page, queryClient]);

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="flex w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        <div className="flex items-center gap-3 px-5 pb-2 pt-5">
          <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Wrench className="size-5" />
          </div>
          <div className="leading-tight">
            <p className="text-sm font-semibold">WP Local Runtime</p>
            <p className="text-[11px] text-muted-foreground">Portable WP dev stack</p>
          </div>
        </div>

        <nav className="mt-4 flex-1 space-y-0.5 overflow-y-auto px-3" aria-label="Primary">
          {NAV.map((item) => (
            <button
              key={item.id}
              onClick={() => setPage(item.id)}
              aria-current={page === item.id ? "page" : undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
                page === item.id
                  ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              )}
            >
              <item.icon className="size-4 shrink-0" />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="border-t border-sidebar-border px-5 py-4 text-[11px] leading-relaxed text-muted-foreground">
          <p>Phase 1 · Foundation</p>
          <p>Apache · PHP · MariaDB on demand</p>
        </div>
      </aside>

      {/* Main */}
      <main className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto max-w-6xl px-8 py-8">
          {page === "dashboard" && (
            <DashboardPage onNavigate={(p) => setPage(p as PageId)} />
          )}
          {page === "projects" && <ProjectsPage />}
          {page === "runtimes" && (
            <FutureModulePage
              title="Runtime Manager"
              phase="Phases 2–4"
              description="Discover, download, verify and install Apache, PHP and MariaDB versions on demand from official sources — nothing is bundled, nothing is hardcoded."
            />
          )}
          {page === "apache" && (
            <FutureModulePage
              title="Apache"
              phase="Phase 3"
              description="Lifecycle management, configuration validation, virtual hosts and PHP FastCGI integration via proxy_fcgi."
            />
          )}
          {page === "php" && (
            <FutureModulePage
              title="PHP"
              phase="Phase 2"
              description="Multiple PHP versions side by side, generated php.ini with detected extensions, CLI/CGI testing and per-project version selection."
            />
          )}
          {page === "mariadb" && (
            <FutureModulePage
              title="MariaDB"
              phase="Phase 4"
              description="Version discovery, isolated data directories per major version, database creation, backup and restore — as a user process, never a Windows service."
            />
          )}
          {page === "downloads" && (
            <DownloadsPage />
          )}
          {page === "logs" && <LogsPage />}
          {page === "settings" && <SettingsPage />}
        </div>
      </main>
    </div>
  );
}

function DownloadsPage() {
  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  return (
    <FutureModulePage
      title="Downloads"
      phase="Phase 2"
      description="The resumable, checksum-verified download engine with progress, speed and retry. Download history will appear here, backed by the downloads table that already exists in SQLite."
    >
      <div className="rounded-lg border px-4 py-3 text-sm text-muted-foreground">
        Active downloads:{" "}
        <span className="font-medium text-foreground">
          {dashboard.data?.activeDownloadCount ?? "—"}
        </span>{" "}
        · Download directory:{" "}
        <code className="break-all font-mono text-xs">
          {dashboard.data?.paths.downloadsDir ?? "—"}
        </code>
      </div>
    </FutureModulePage>
  );
}

function LogsPage() {
  const activity = useQuery({ queryKey: ["activity"], queryFn: () => api.activity(50) });
  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight">
          <FileSearch className="size-6" /> Logs
        </h1>
        <p className="text-sm text-muted-foreground">
          Application activity recorded in SQLite. Per-service logs (Apache
          error/access, MariaDB error log, PHP errors) appear here as each
          runtime lands in Phases 2–4; raw files live in{" "}
          <code className="rounded bg-muted px-1">logs/</code>.
        </p>
      </div>
      {activity.isPending ? (
        <p className="text-sm text-muted-foreground">Loading logs…</p>
      ) : activity.isError ? (
        <p className="text-sm text-red-600 dark:text-red-400">
          Could not load logs: {String(activity.error)}
        </p>
      ) : (activity.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">No log entries yet.</p>
      ) : (
        <div className="rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">Time</th>
                <th className="px-4 py-2.5 font-medium">Level</th>
                <th className="px-4 py-2.5 font-medium">Message</th>
              </tr>
            </thead>
            <tbody>
              {activity.data!.map((a) => (
                <tr key={a.id} className="border-b last:border-0">
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">
                    {new Date(a.createdAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-xs font-medium",
                        a.level === "error" && "bg-red-500/10 text-red-600 dark:text-red-400",
                        a.level === "warn" && "bg-amber-500/10 text-amber-600 dark:text-amber-400",
                        a.level === "info" && "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
                      )}
                    >
                      {a.level}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">{a.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
