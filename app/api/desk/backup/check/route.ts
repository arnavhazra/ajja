import { createHash } from "node:crypto";
import { strFromU8, unzipSync } from "fflate";
import { getSession } from "@/lib/auth";
import { decryptBackup } from "@/lib/backup";

export const maxDuration = 120;

const MAX_UPLOAD_BYTES = 350 * 1024 * 1024;
const MAX_UNZIPPED_BYTES = 700 * 1024 * 1024;
const MAX_ENTRY_BYTES = 60 * 1024 * 1024;

function sha256(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return new Response("Not found", { status: 404 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ ok: false, message: "Choose a backup file first." }, { status: 400 });
  if (file.size > MAX_UPLOAD_BYTES) return Response.json({ ok: false, message: "That backup is too large to check here." }, { status: 400 });

  try {
    let bytes = new Uint8Array(await file.arrayBuffer());
    const encrypted = bytes.length > 5 && Buffer.from(bytes.subarray(0, 5)).toString("ascii") === "AJBA1";
    if (encrypted) {
      const secret = process.env.SESSION_SECRET;
      if (!secret) return Response.json({ ok: false, message: "This encrypted backup cannot be opened on this site." }, { status: 400 });
      bytes = decryptBackup(bytes, secret);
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
    if (expandedTooFar) return Response.json({ ok: false, message: "That backup expands beyond the safe check limit." }, { status: 400 });
    if (!entries["data.json"]) return Response.json({ ok: false, message: "data.json is missing; this is not a shop backup." }, { status: 400 });

    const data = JSON.parse(strFromU8(entries["data.json"])) as Record<string, unknown>;
    const required = ["products", "images", "categories", "collections", "collectionProducts", "enquiries", "testimonials", "settings"];
    const missing = required.filter((key) => !Array.isArray(data[key]));
    if (missing.length) return Response.json({ ok: false, message: `Missing backup tables: ${missing.join(", ")}.` }, { status: 400 });

    const mediaManifest = entries["media-manifest.json"] ? (JSON.parse(strFromU8(entries["media-manifest.json"])) as { file?: string | null; sha256?: string | null }[]) : [];
    let mediaChecked = 0;
    const mediaErrors: string[] = [];
    for (const item of mediaManifest) {
      if (!item.file) continue;
      const stored = entries[item.file];
      if (!stored) {
        mediaErrors.push(`${item.file} is missing`);
        continue;
      }
      if (item.sha256 && sha256(stored) !== item.sha256) {
        mediaErrors.push(`${item.file} does not match its checksum`);
        continue;
      }
      mediaChecked += 1;
    }

    const counts = Object.fromEntries(required.map((key) => [key, (data[key] as unknown[]).length]));
    return Response.json({
      ok: mediaErrors.length === 0,
      encrypted,
      dryRun: true,
      counts,
      mediaChecked,
      mediaTotal: mediaManifest.filter((item) => item.file).length,
      warnings: mediaErrors.slice(0, 10),
      message: mediaErrors.length
        ? "The backup opened, but some photographs need attention before restoring."
        : "The backup opens correctly. This check did not change the live site.",
    });
  } catch (error) {
    return Response.json(
      { ok: false, message: error instanceof Error ? error.message : "That file could not be read as a backup." },
      { status: 400 },
    );
  }
}
