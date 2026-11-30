"use client";

import { useState } from "react";

type BackupOption = { pathname: string; uploadedAt: string; size: number };
type RestoreResult = { ok: boolean; message: string; counts?: Record<string, number>; mediaReuploaded?: number };

export function RestoreBackup({ backups }: { backups: BackupOption[] }) {
  const [pathname, setPathname] = useState(backups[0]?.pathname ?? "");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<RestoreResult | null>(null);

  async function restore(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setResult(null);
    try {
      const response = await fetch("/api/desk/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pathname, confirm }),
      });
      setResult((await response.json()) as RestoreResult);
    } catch {
      setResult({ ok: false, message: "The restore did not finish. Try again or ask for help before clicking anything else." });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="grid max-w-2xl gap-3 rounded border border-line bg-surface-low p-4">
      <div>
        <h2 className="text-2xl">Restore an automatic backup</h2>
        <p className="desk-note">
          This replaces the pieces, photos, messages, and site words with the copy you choose. A fresh encrypted safety copy is saved first.
        </p>
      </div>
      {backups.length ? (
        <form onSubmit={restore} className="grid gap-3">
          <label className="grid gap-1">
            Backup copy
            <select className="field" value={pathname} onChange={(event) => setPathname(event.target.value)}>
              {backups.map((backup) => (
                <option key={backup.pathname} value={backup.pathname}>
                  {backup.uploadedAt.slice(0, 16).replace("T", " ")} · {(backup.size / 1024 / 1024).toFixed(1)} MB
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1">
            Type RESTORE to confirm
            <input className="field" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="off" />
          </label>
          <button className="btn bg-sold text-wall w-fit" type="submit" disabled={pending || confirm !== "RESTORE"}>
            {pending ? "Restoring…" : "Restore this copy"}
          </button>
        </form>
      ) : (
        <p className="desk-note">No automatic encrypted copies exist yet. They are made by the daily site job after it is configured.</p>
      )}
      {result ? (
        <p role="status" className={result.ok ? "border-l-2 border-ok pl-3" : "border-l-2 border-sold pl-3"}>
          {result.message}
        </p>
      ) : null}
    </section>
  );
}
