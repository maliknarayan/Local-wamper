import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2 } from "lucide-react";
import { api, type AppSettings, type ThemePreference } from "@/lib/tauri";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const inputCls =
  "h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

export function SettingsPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ["settings"], queryFn: api.settings });
  const dashboard = useQuery({ queryKey: ["dashboard"], queryFn: api.dashboard });

  const [draft, setDraft] = useState<AppSettings | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (settings.data) setDraft(settings.data);
  }, [settings.data]);

  const save = useMutation({
    mutationFn: api.updateSettings,
    onSuccess: (next) => {
      setDraft(next);
      setSaved(true);
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["settings"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard"] });
      window.setTimeout(() => setSaved(false), 2000);
    },
    onError: (e) => setError(String(e)),
  });

  if (settings.isPending || !draft) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading settings…
      </div>
    );
  }
  if (settings.isError) {
    return (
      <p className="text-sm text-red-600 dark:text-red-400">
        Could not load settings: {String(settings.error)}. Run the app via{" "}
        <code className="rounded bg-muted px-1">npm run tauri dev</code>.
      </p>
    );
  }

  const dirty = JSON.stringify(draft) !== JSON.stringify(settings.data);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Stored in the local SQLite database — no account, no telemetry.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Applied immediately and persisted.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2" role="radiogroup" aria-label="Theme">
            {(["system", "light", "dark"] as ThemePreference[]).map((t) => (
              <Button
                key={t}
                type="button"
                variant={draft.theme === t ? "default" : "outline"}
                className="capitalize"
                aria-checked={draft.theme === t}
                role="radio"
                onClick={() => setDraft({ ...draft, theme: t })}
              >
                {t}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Service ports</CardTitle>
          <CardDescription>
            Used when Apache and MariaDB are installed (Phases 3–4). Port
            conflicts will be reported by Diagnostics (Phase 6) with a
            one-click switch to a free port.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">Apache HTTP port</span>
            <input
              className={inputCls}
              type="number"
              min={1}
              max={65535}
              value={draft.apachePort}
              onChange={(e) =>
                setDraft({ ...draft, apachePort: Number(e.target.value) })
              }
            />
          </label>
          <label className="space-y-1.5 text-sm">
            <span className="font-medium">MariaDB port</span>
            <input
              className={inputCls}
              type="number"
              min={1}
              max={65535}
              value={draft.mariadbPort}
              onChange={(e) =>
                setDraft({ ...draft, mariadbPort: Number(e.target.value) })
              }
            />
          </label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data directory</CardTitle>
          <CardDescription>
            {dashboard.data?.paths.portable
              ? "Portable mode — data lives next to the executable."
              : "Executable folder is not writable; using your user profile."}{" "}
            Custom data directories arrive with the settings expansion in a
            later phase; the path is resolved dynamically, never hardcoded.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-1 text-sm">
          <p className="break-all font-mono text-xs">
            {dashboard.data?.paths.root ?? "—"}
          </p>
          <p className="text-xs text-muted-foreground">
            Override for development: set the{" "}
            <code className="rounded bg-muted px-1">WP_LOCAL_RUNTIME_HOME</code>{" "}
            environment variable before launching.
          </p>
        </CardContent>
      </Card>

      {error && (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        <Button
          onClick={() => save.mutate(draft)}
          disabled={!dirty || save.isPending}
          className={cn("min-w-32")}
        >
          {save.isPending ? <Loader2 className="animate-spin" /> : saved ? <Check /> : null}
          {saved ? "Saved" : "Save settings"}
        </Button>
        {dirty && <span className="text-xs text-muted-foreground">Unsaved changes</span>}
      </div>
    </div>
  );
}
