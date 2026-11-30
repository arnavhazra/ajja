import { list } from "@vercel/blob";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { getSession } from "@/lib/auth";
import { decryptBackup } from "@/lib/backup";
import { runScheduledBackup } from "@/lib/backup-job";
import { getDb } from "@/lib/db";
import { auditLog } from "@/lib/db/schema";
import { restoreBackupBytes } from "@/lib/restore-backup";

export const maxDuration = 300;

const restoreSchema = z.object({
  pathname: z.string().regex(/^backups\/ajja-[A-Za-z0-9._-]+\.zip\.enc$/),
  confirm: z.literal("RESTORE"),
});

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return new Response("Not found", { status: 404 });
  const parsed = restoreSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ ok: false, message: "Type RESTORE and choose an automatic backup first." }, { status: 400 });
  }
  const secret = process.env.SESSION_SECRET;
  if (!secret) return Response.json({ ok: false, message: "Backup encryption is not configured on this site." }, { status: 500 });

  try {
    const blobs = await list({ prefix: "backups/ajja-", limit: 1000 });
    const backup = blobs.blobs.find((blob) => blob.pathname === parsed.data.pathname);
    if (!backup) return Response.json({ ok: false, message: "That automatic backup is not there anymore." }, { status: 404 });

    const preRestore = await runScheduledBackup();
    if (!preRestore.ok) {
      return Response.json({ ok: false, message: `A fresh safety copy could not be saved, so nothing was restored: ${preRestore.message}` }, { status: 502 });
    }

    const response = await fetch(backup.url, { signal: AbortSignal.timeout(30_000) });
    if (!response.ok) return Response.json({ ok: false, message: "The backup copy could not be downloaded." }, { status: 502 });
    const encrypted = new Uint8Array(await response.arrayBuffer());
    const zipped = decryptBackup(encrypted, secret);
    const result = await restoreBackupBytes(zipped);

    await getDb().insert(auditLog).values({
      userId: session.userId,
      action: "Restored an automatic backup",
      entity: "backup",
      entityId: parsed.data.pathname,
      meta: { counts: result.counts, mediaReuploaded: result.mediaReuploaded, mediaMissing: result.mediaMissing },
    });
    for (const tag of ["catalog", "studio", "settings"]) revalidateTag(tag, { expire: 0 });
    return Response.json({
      ok: true,
      ...result,
      message: "The backup was restored. Check the pieces and messages before you continue.",
    });
  } catch (error) {
    return Response.json(
      { ok: false, message: error instanceof Error ? error.message : "The restore did not finish. Nothing else was changed after the safety copy." },
      { status: 500 },
    );
  }
}
