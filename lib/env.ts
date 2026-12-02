import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().min(1),
});

const productionKeys = ["SESSION_SECRET", "CRON_SECRET"] as const;
const productionStorageKeys = [
  "AWS_ACCESS_KEY_ID",
  "AWS_SECRET_ACCESS_KEY",
  "AWS_ENDPOINT_URL_S3",
  "AWS_REGION",
  "NEON_MEDIA_BUCKET",
  "NEON_BACKUP_BUCKET",
] as const;

export function assertEnv() {
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error("Shop environment is incomplete: DATABASE_URL.");
  }
  if (process.env.NODE_ENV !== "production") return;
  const missing: string[] = productionKeys.filter((key) => !process.env[key]);
  // E2E uses a loopback object-store mock. Real production deployments must
  // have the Neon S3 credential and bucket configuration instead.
  if (!process.env.E2E_BLOB_API_URL) missing.push(...productionStorageKeys.filter((key) => !process.env[key]));
  if (missing.length) {
    throw new Error(`Missing production environment: ${missing.join(", ")}`);
  }
}
