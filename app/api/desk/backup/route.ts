import { revalidateTag } from "next/cache";
import { getSession } from "@/lib/auth";
import { buildBackupZip } from "@/lib/backup";
import { getDb } from "@/lib/db";
import { auditLog, siteSettings } from "@/lib/db/schema";
import { withDefaults } from "@/lib/settings";

export const maxDuration = 300;

export async function GET() {
  const session = await getSession();
  if (!session) return new Response("Not found", { status: 404 });

  let zipped: Uint8Array;
  let createdAt: string;
  try {
    ({ zipped, createdAt } = await buildBackupZip({ includeMedia: true }));
  } catch (error) {
    const message = error instanceof Error ? error.message : "A photo could not be downloaded — backup stopped.";
    return new Response(message, { status: 502 });
  }

  const db = getDb();
  const rows = await db.select().from(siteSettings);
  const current = withDefaults(rows.find((row) => row.key === "shop")?.value);
  const next = {
    ...current,
    lastBackupAt: createdAt,
    lastBackupKind: "manual download",
    lastBackupError: "",
    lastBackupSize: zipped.byteLength,
    lastBackupLocation: "downloaded file",
  };
  await db
    .insert(siteSettings)
    .values({ key: "shop", value: next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: { value: next, updatedAt: new Date() },
    });

  await db.insert(auditLog).values({
    userId: session.userId,
    action: "Exported full database backup",
    entity: "backup",
    entityId: null,
    meta: { bytes: zipped.byteLength },
  });
  revalidateTag("settings", { expire: 0 });

  return new Response(Buffer.from(zipped), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="ajja-backup-${createdAt.slice(0, 10)}.zip"`,
      "Cache-Control": "no-store",
    },
  });
}
