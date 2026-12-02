import "server-only";

import { listStorageObjects, putStorageObject, deleteStorageObjectByUrl } from "./storage";
import { revalidateTag } from "next/cache";
import { buildBackupZip, encryptBackup } from "./backup";
import { getDb } from "./db";
import { siteSettings } from "@/lib/db/schema";
import { withDefaults } from "./settings";
import { sendOwnerEmail } from "./email";

async function alertBackupFailure(message: string) {
  try {
    const mailed = await sendOwnerEmail(
      "Automatic site backup failed",
      `The automatic encrypted site backup did not finish.\n\nProblem: ${message}\n\nThe site is still running, but this backup should be checked in the desk under Files.`,
    );
    if (!mailed.sent) console.error("Backup failure email not sent", mailed.reason);
  } catch (error) {
    console.error("Backup failure email failed", error instanceof Error ? error.message : "unknown");
  }
}

async function writeBackupSettings(patch: Record<string, unknown>) {
  const db = getDb();
  const rows = await db.select().from(siteSettings);
  const current = withDefaults(rows.find((row) => row.key === "shop")?.value);
  const next = { ...current, ...patch };
  await db
    .insert(siteSettings)
    .values({ key: "shop", value: next, updatedAt: new Date() })
    .onConflictDoUpdate({ target: siteSettings.key, set: { value: next, updatedAt: new Date() } });
  revalidateTag("settings", { expire: 0 });
}

/** Daily encrypted disaster-recovery copy. The blob is public only in the
 * technical sense that its URL is unguessable; the bytes are AES-GCM encrypted
 * with SESSION_SECRET before upload, so the backup does not expose enquiries
 * or catalog data.
 */
export async function runScheduledBackup() {
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    const message = "Backup storage is not configured.";
    await writeBackupSettings({ lastBackupError: message });
    await alertBackupFailure(message);
    return { ok: false as const, message };
  }
  try {
    const { zipped, createdAt } = await buildBackupZip({ includeMedia: true });
    const encrypted = encryptBackup(zipped, secret);
    const pathname = `backups/ajja-${createdAt.replace(/[:.]/g, "-")}.zip.enc`;
    await putStorageObject(pathname, encrypted, "application/octet-stream", process.env.NEON_BACKUP_BUCKET || "ajja-backups");

    const existing = await listStorageObjects("backups/ajja-", process.env.NEON_BACKUP_BUCKET || "ajja-backups", 1000);
    const old = existing
      .filter((object) => object.key.endsWith(".zip.enc"))
      .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
      .slice(14);
    await Promise.allSettled(old.map((object) => deleteStorageObjectByUrl(object.url, process.env.NEON_BACKUP_BUCKET || "ajja-backups")));

    await writeBackupSettings({
      lastBackupAt: createdAt,
      lastBackupKind: "automatic encrypted copy",
      lastBackupError: "",
      lastBackupSize: encrypted.byteLength,
      lastBackupLocation: pathname,
    });
    return { ok: true as const, pathname, bytes: encrypted.byteLength };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The automatic backup did not finish.";
    await writeBackupSettings({ lastBackupError: message }).catch(() => undefined);
    await alertBackupFailure(message);
    return { ok: false as const, message };
  }
}
