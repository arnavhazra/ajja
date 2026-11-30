"use client";

import { useState } from "react";

type CheckResult = {
  ok: boolean;
  message: string;
  counts?: Record<string, number>;
  mediaChecked?: number;
  mediaTotal?: number;
  warnings?: string[];
};

export function BackupCheck() {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);

  async function check(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(true);
    setResult(null);
    try {
      const response = await fetch("/api/desk/backup/check", { method: "POST", body: data });
      setResult((await response.json()) as CheckResult);
    } catch {
      setResult({ ok: false, message: "The check did not finish. Try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="grid max-w-2xl gap-3 rounded border border-line bg-surface-low p-4">
      <div>
        <h2 className="text-2xl">Check a backup before using it</h2>
        <p className="desk-note">This opens the file and shows what is inside. It does not change the live site.</p>
      </div>
      <form onSubmit={check} className="grid gap-3">
        <label className="grid gap-1">
          Backup file
          <input className="field" type="file" name="file" accept=".zip,.enc,application/zip,application/octet-stream" required />
        </label>
        <button className="btn btn-secondary w-fit" type="submit" disabled={pending}>
          {pending ? "Checking…" : "Check backup"}
        </button>
      </form>
      {result ? (
        <div role="status" className={result.ok ? "border-l-2 border-ok pl-3" : "border-l-2 border-sold pl-3"}>
          <p className="font-medium">{result.message}</p>
          {result.counts ? (
            <p className="mt-1 text-sm text-tar-soft">
              {result.counts.products ?? 0} pieces · {result.counts.images ?? 0} photo records · {result.counts.enquiries ?? 0} messages · {result.mediaChecked ?? 0}/{result.mediaTotal ?? 0} photo files checked
            </p>
          ) : null}
          {result.warnings?.length ? <p className="mt-1 text-sm text-sold">{result.warnings.join("; ")}</p> : null}
        </div>
      ) : null}
    </section>
  );
}
