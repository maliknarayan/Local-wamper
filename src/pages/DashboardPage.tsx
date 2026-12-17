import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Database,
  DownloadCloud,
  FolderOpen,
  Globe,
  Loader2,
  Play,
  Power,
  Server,
  Square,
} from "lucide-react";
import { api, type ServiceStatus } from "@/lib/tauri";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

function statusBadge(s: ServiceStatus) {
  switch (s.state) {
    case "running":
      return <Badge variant="running"><span className="size-1.5 rounded-full bg-emerald-500" />Running</Badge>;
    case "starting":
    case "installing":
      return <Badge variant="busy"><Loader2 className="size-3 animate-spin" />Working</Badge>;
    case "error":
      return <Badge variant="error">Error</Badge>;
    case "not_installed":
      return <Badge variant="stopped">Not installed</Badge>;
    default:
      return <Badge variant="stopped"><span className="size-1.5 rounded-full bg-zinc-400" />Stopped</Badge>;
  }
}

function ServiceCard({
  title,
  icon: Icon,
  status,
  emptyHint,
}: {
  title: string;
  icon: typeof Server;
  status: ServiceStatus;
  emptyHint: string;
}) {
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Icon className="size-4" /> {title}
        </CardTitle>
        {statusBadge(status)}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-semibold tracking-tight">
          {status.version ?? (
            <span className="text-base font-normal text-muted-foreground">
              No version installed
            </span>
          )}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">
          {status.version
            ? status.port
              ? `Listening on port ${status.port}`
              : "Installed · stopped"
            : emptyHint}
        </p>
      </CardContent>
    </Card>
  );
}

export function DashboardPage({ onNavigate }: { onNavigate: (p: string) => void }) {
  const queryClient = useQueryClient();
  const [actionMessage, setActionMessage] = useState<{
    kind: "error" | "info";
    text: string;
  } | null>(null);

  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });
  const activity = useQuery({ queryKey: ["activity"], queryFn: () => api.activity(12) });

  const afterAction = () => {
    queryClient.invalidateQueries({ queryKey: ["dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["activity"] });
  };

  const startAll = useMutation({
    mutationFn: api.startAll,
    onSuccess: (msg) => {
      setActionMessage({ kind: "info", text: msg });
      afterAction();
    },
    onError: (e) => {
      setActionMessage({ kind: "error", text: String(e) });
      afterAction();
    },
  });

  const stopAll = useMutation({
    mutationFn: api.stopAll,
    onSuccess: (msg) => {
      setActionMessage({ kind: "info", text: msg });
      afterAction();
    },
    onError: (e) => {
      setActionMessage({ kind: "error", text: String(e) });
      afterAction();
    },
  });

  const busy = startAll.isPending || stopAll.isPending;
  const d = dashboard.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Portable WordPress development environment
            {d?.paths.portable ? " · portable mode" : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={() => startAll.mutate()}
            disabled={busy || !d}
            title={d && d.installedRuntimeCount === 0 ? "Install a runtime first (Phase 2+)" : "Start all services"}
          >
            {startAll.isPending ? <Loader2 className="animate-spin" /> : <Play />}
            Start All
          </Button>
          <Button
            variant="outline"
            onClick={() => stopAll.mutate()}
            disabled={busy || !d}
          >
            {stopAll.isPending ? <Loader2 className="animate-spin" /> : <Square />}
            Stop All
          </Button>
        </div>
      </div>

      {actionMessage && (
        <div
          className={cn(
            "flex items-start gap-2 rounded-lg border px-4 py-3 text-sm",
            actionMessage.kind === "error"
              ? "border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
              : "border-border bg-muted text-foreground",
          )}
          role="status"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{actionMessage.text}</span>
        </div>
      )}

      {dashboard.isPending && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Loading application state…
        </div>
      )}

      {dashboard.isError && (
        <Card className="border-red-500/30">
          <CardContent className="pt-5 text-sm text-red-600 dark:text-red-400">
            Could not load dashboard state from the Rust backend:{" "}
            {String(dashboard.error)}
            <p className="mt-2 text-muted-foreground">
              If you opened this page in a browser, run the app with{" "}
              <code className="rounded bg-muted px-1 py-0.5">npm run tauri dev</code>{" "}
              instead — the backend (SQLite, process manager) only exists inside Tauri.
            </p>
          </CardContent>
        </Card>
      )}

      {d && (
        <>
          <div className="grid gap-4 md:grid-cols-3">
            <ServiceCard
              title="Apache"
              icon={Server}
              status={d.apache}
              emptyHint="Runtime Manager · Phase 3"
            />
            <ServiceCard
              title="PHP"
              icon={Globe}
              status={d.php}
              emptyHint="Runtime Manager · Phase 2"
            />
            <ServiceCard
              title="MariaDB"
              icon={Database}
              status={d.mariadb}
              emptyHint="Runtime Manager · Phase 4"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-4">
            {[
              {
                label: "WordPress projects",
                value: d.projectCount,
                icon: FolderOpen,
                page: "projects",
              },
              {
                label: "Running sites",
                value: d.runningSiteCount,
                icon: Globe,
                page: "projects",
              },
              {
                label: "Active downloads",
                value: d.activeDownloadCount,
                icon: DownloadCloud,
                page: "downloads",
              },
              {
                label: "Installed runtimes",
                value: d.installedRuntimeCount,
                icon: Server,
                page: "runtimes",
              },
            ].map((s) => (
              <button
                key={s.label}
                onClick={() => onNavigate(s.page)}
                className="text-left"
              >
                <Card className="transition-colors hover:bg-accent/50">
                  <CardHeader className="flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium text-muted-foreground">
                      {s.label}
                    </CardTitle>
                    <s.icon className="size-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-semibold">{s.value}</div>
                  </CardContent>
                </Card>
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Card className="lg:col-span-3">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Power className="size-4" /> Recent activity
                </CardTitle>
              </CardHeader>
              <CardContent>
                {activity.data && activity.data.length > 0 ? (
                  <ul className="space-y-2.5">
                    {activity.data.map((a) => (
                      <li key={a.id} className="flex items-start justify-between gap-4 text-sm">
                        <span className="flex items-start gap-2">
                          <span
                            className={cn(
                              "mt-1.5 size-1.5 shrink-0 rounded-full",
                              a.level === "error"
                                ? "bg-red-500"
                                : a.level === "warn"
                                  ? "bg-amber-500"
                                  : "bg-emerald-500",
                            )}
                          />
                          {a.message}
                        </span>
                        <time className="shrink-0 text-xs text-muted-foreground">
                          {new Date(a.createdAt).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </time>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    No activity yet — actions you take will be recorded here.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Application data</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div>
                  <span className="text-muted-foreground">Data directory</span>
                  <p className="break-all font-mono text-xs">{d.paths.root}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Database</span>
                  <p className="break-all font-mono text-xs">{d.paths.databaseFile}</p>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="text-muted-foreground">Version</span>
                  <Badge variant="outline">v{d.appVersion}</Badge>
                </div>
                <p className="pt-1 text-xs text-muted-foreground">
                  {d.paths.portable
                    ? "Portable mode: all runtimes, projects and settings live next to the executable."
                    : "The executable folder is not writable, so data is stored in your user profile instead."}
                </p>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
