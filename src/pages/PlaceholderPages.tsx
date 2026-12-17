import { useQuery } from "@tanstack/react-query";
import { Construction, FolderOpen } from "lucide-react";
import { api } from "@/lib/tauri";
import { Card, CardContent } from "@/components/ui/card";

/**
 * Phase-gated module pages. These are honest empty states — each names the
 * phase that ships the module (see docs/PHASE1_CHECKLIST.md) and shows real
 * data from SQLite where a table already exists. No dead buttons.
 */
export function FutureModulePage({
  title,
  phase,
  description,
  children,
}: {
  title: string;
  phase: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
      </div>
      <Card>
        <CardContent className="flex items-start gap-3 pt-5">
          <Construction className="mt-0.5 size-5 shrink-0 text-amber-500" />
          <div className="text-sm">
            <p className="font-medium">Ships in {phase}</p>
            <p className="mt-1 text-muted-foreground">
              The foundation for this module is already in place: the directory
              layout on disk, the SQLite tables, the typed API contracts in{" "}
              <code className="rounded bg-muted px-1">src/lib/tauri.ts</code>{" "}
              and the Rust module slots described in{" "}
              <code className="rounded bg-muted px-1">docs/ARCHITECTURE.md</code>.
              Nothing here is faked — when the phase lands, this page becomes
              fully functional without changing the shell.
            </p>
          </div>
        </CardContent>
      </Card>
      {children}
    </div>
  );
}

export function ProjectsPage() {
  const projects = useQuery({ queryKey: ["projects"], queryFn: api.projects });
  const list = projects.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Projects</h1>
        <p className="text-sm text-muted-foreground">
          WordPress sites registered with WP Local Runtime. The creation
          wizard (domain, database, Apache vhost, WordPress download) ships
          in Phase 5.
        </p>
      </div>

      {projects.isPending ? (
        <p className="text-sm text-muted-foreground">Loading projects…</p>
      ) : projects.isError ? (
        <p className="text-sm text-red-600 dark:text-red-400">
          Could not load projects: {String(projects.error)}
        </p>
      ) : list.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <FolderOpen className="size-8 text-muted-foreground" />
            <p className="font-medium">No WordPress projects yet</p>
            <p className="max-w-md text-sm text-muted-foreground">
              Projects are stored in <code>projects/</code> inside the data
              directory and registered in SQLite. Create your first site from
              the wizard in Phase 5 — or add an existing WordPress folder.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {list.map((p) => (
            <Card key={p.id}>
              <CardContent className="pt-5 text-sm">
                <p className="font-medium">{p.name}</p>
                <p className="mt-1 break-all font-mono text-xs text-muted-foreground">
                  {p.path}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {p.domain ?? "no domain"} · PHP {p.phpVersion ?? "—"} · DB{" "}
                  {p.databaseName ?? "—"} · {p.status}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
