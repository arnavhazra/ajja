import { Suspense } from "react";
import { DeskRowsSkeleton } from "@/components/desk/skeleton";
import { Flash, one } from "@/components/desk/flash";
import { BackupCheck } from "@/components/desk/backup-check";
import { ImportFile } from "@/components/desk/import-file";
import { RestoreBackup } from "@/components/desk/restore-backup";
import { requireDesk } from "@/lib/desk-data";
import { listStorageObjects } from "@/lib/storage";
import { getSettings } from "@/lib/public-data";

export default function FilesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Suspense fallback={<DeskRowsSkeleton />}>
      <Files searchParams={searchParams} />
    </Suspense>
  );
}

async function Files({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireDesk();
  const params = await searchParams;
  const settings = await getSettings();
  let backupBlobs: { pathname: string; uploadedAt: string; size: number }[] = [];
  try {
    const objects = await listStorageObjects("backups/ajja-", process.env.NEON_BACKUP_BUCKET || "ajja-backups", 30);
    backupBlobs = objects
      .filter((object) => object.key.endsWith(".zip.enc"))
      .map((object) => ({ pathname: object.key, uploadedAt: object.uploadedAt.toISOString(), size: object.size }));
  } catch {
    backupBlobs = [];
  }
  return (
    <main className="desk-page">
      <Flash note={one(params.note)} undo="" back="/files" />
      <div className="desk-lead">
        <h1 className="text-4xl">Files</h1>
        <p className="desk-note">Bring in names and prices from a spreadsheet. Save a copy of the words and the photographs.</p>
      </div>
      <section className="grid max-w-2xl gap-1 rounded border border-line bg-surface-low p-4" aria-label="Backup status">
        <h2 className="text-2xl">Backup status</h2>
        <p>{settings.lastBackupAt ? `Last copy: ${settings.lastBackupAt.slice(0, 10)} (${settings.lastBackupKind || "saved copy"}).` : "No copy has been saved yet — waiting for first copy."}</p>
        {!settings.lastBackupAt ? (
          <a className="btn btn-primary mt-2 w-fit" href="/api/desk/backup">
            Save first backup copy now
          </a>
        ) : null}
        {settings.lastBackupError ? <p className="text-sold">Last automatic copy problem: {settings.lastBackupError}</p> : null}
        {settings.lastBackupSize ? <p className="desk-note">Copy size: {(settings.lastBackupSize / 1024 / 1024).toFixed(1)} MB.</p> : null}
        <p className="desk-note">Automatic copies are encrypted before they leave the database. Keep a downloaded copy somewhere safe too.</p>
      </section>
      <div className="flex flex-wrap gap-2">
        <a className="btn btn-secondary" href="/api/desk/export">
          Download the list
        </a>
        <a className="btn btn-primary" href="/api/desk/backup">
          Save a copy
        </a>
      </div>
      <RestoreBackup backups={backupBlobs} />
      <BackupCheck />
      <ImportFile />
    </main>
  );
}
