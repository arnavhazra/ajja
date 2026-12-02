import "server-only";

import { listStorageObjects } from "./storage";
import { sql } from "drizzle-orm";
import { getDb } from "./db";
import { getSettings } from "./public-data";

export type SiteHealth = {
  ok: boolean;
  checks: {
    database: "ok" | "down";
    storage: "ok" | "down" | "not_configured";
    email: "configured" | "not_configured";
    backup: "ok" | "failed" | "never_run";
  };
};

export async function checkSiteHealth(): Promise<SiteHealth> {
  let database: SiteHealth["checks"]["database"] = "down";
  try {
    await getDb().execute(sql`select 1`);
    database = "ok";
  } catch {
    database = "down";
  }

  let storage: SiteHealth["checks"]["storage"] = "not_configured";
  if (process.env.AWS_ENDPOINT_URL_S3 || process.env.E2E_BLOB_API_URL) {
    try {
      await listStorageObjects("", process.env.NEON_MEDIA_BUCKET || "ajja-media", 1);
      storage = "ok";
    } catch {
      storage = "down";
    }
  }

  const email = process.env.OWNER_EMAIL && process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? "configured" : "not_configured";
  let lastBackupAt = "";
  let lastBackupError = "";
  try {
    const settings = await getSettings();
    lastBackupAt = settings.lastBackupAt;
    lastBackupError = settings.lastBackupError;
  } catch {
    // Database failure is already reported by the database check; health must
    // still return a structured 503 rather than crashing while reading settings.
  }
  const backup = lastBackupError ? "failed" : lastBackupAt ? "ok" : "never_run";
  return {
    ok: database === "ok" && storage === "ok" && backup !== "failed",
    checks: {
      database,
      storage,
      email,
      backup,
    },
  };
}
