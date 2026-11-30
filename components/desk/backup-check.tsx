"use client";

import { useState } from "react";
import { strFromU8, unzipSync } from "fflate";

type CheckResult = {
  ok: boolean;
  message: string;
  counts?: Record<string, number>;
  mediaChecked?: number;
  mediaTotal?: number;
  warnings?: string[];
};

const MAX_UPLOAD_BYTES = 350 * 1024 * 1024;
const MAX_UNZIPPED_BYTES = 700 * 1024 * 1024;
const MAX_ENTRY_BYTES = 60 * 1024 * 1024;
const REQUIRED = ["products", "images", "categories", "collections", "collectionProducts", "enquiries", "testimonials", "settings"];

async function sha256(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest("SHA-256", copy.buffer);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function BackupCheck() {
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<CheckResult | null>(null);

  async function check(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("file");
    if (!(file instanceof File)) return;
    setPending(true);
    setResult(null);
    try {
      if (file.size > MAX_UPLOAD_BYTES) throw new Error("That backup is too large to check here.");
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.length > 5 && new TextDecoder().decode(bytes.slice(0, 5)) === "AJBA1") {
        setResult({
          ok: true,
          message: "This is an encrypted automatic copy. Use the restore list above; the site checks it again before restoring.",
        });
        return;
      }

      let originalBytes = 0;
      let expandedTooFar = false;
      const entries = unzipSync(bytes, {
        filter: (entry) => {
          originalBytes += entry.originalSize;
          if (entry.originalSize > MAX_ENTRY_BYTES || originalBytes > MAX_UNZIPPED_BYTES) {
            expandedTooFar = true;
            return false;
          }
          return true;
        },
      });
      if (expandedTooFar) throw new Error("That backup expands beyond the safe check limit.");
      if (!entries["data.json"]) throw new Error("data.json is missing; this is not a shop backup.");
      const data = JSON.parse(strFromU8(entries["data.json"])) as Record<string, unknown>;
      const missing = REQUIRED.filter((key) => !Array.isArray(data[key]));
      if (missing.length) throw new Error(`Missing backup tables: ${missing.join(", ")}.`);

      const mediaManifest = entries["media-manifest.json"]
        ? (JSON.parse(strFromU8(entries["media-manifest.json"])) as { file?: string | null; sha256?: string | null }[])
        : [];
      let mediaChecked = 0;
      const warnings: string[] = [];
      for (const item of mediaManifest) {
        if (!item.file) continue;
        const stored = entries[item.file];
        if (!stored) warnings.push(`${item.file} is missing`);
        else if (item.sha256 && (await sha256(stored)) !== item.sha256) warnings.push(`${item.file} does not match its checksum`);
        else mediaChecked += 1;
      }
      const counts = Object.fromEntries(REQUIRED.map((key) => [key, (data[key] as unknown[]).length]));
      setResult({
        ok: warnings.length === 0,
        counts,
        mediaChecked,
        mediaTotal: mediaManifest.filter((item) => item.file).length,
        warnings: warnings.slice(0, 10),
        message: warnings.length
          ? "The backup opened, but some photographs need attention before restoring."
          : "The backup opens correctly on this device. Nothing on the live site changed.",
      });
    } catch (error) {
      setResult({ ok: false, message: error instanceof Error ? error.message : "That file could not be read as a backup." });
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="grid max-w-2xl gap-3 rounded border border-line bg-surface-low p-4">
      <div>
        <h2 className="text-2xl">Check a backup before using it</h2>
        <p className="desk-note">This opens the file on this device and shows what is inside. It is not uploaded and does not change the live site.</p>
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
