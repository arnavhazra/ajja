import "server-only";

import { list } from "@vercel/blob";
import { sql } from "drizzle-orm";
import { getDb } from "./db";

export type SiteHealth = {
  ok: boolean;
  checks: {
    database: "ok" | "down";
    storage: "ok" | "down" | "not_configured";
    email: "configured" | "not_configured";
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
  if (process.env.BLOB_READ_WRITE_TOKEN) {
    try {
      await list({ limit: 1 });
      storage = "ok";
    } catch {
      storage = "down";
    }
  }

  const email = process.env.OWNER_EMAIL && process.env.RESEND_API_KEY && process.env.EMAIL_FROM ? "configured" : "not_configured";
  return { ok: database === "ok" && storage === "ok", checks: { database, storage, email } };
}
