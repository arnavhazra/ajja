import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { strToU8, zipSync } from "fflate";
import { getDb } from "./db";
import {
  adminUsers,
  auditLog,
  categories,
  collectionProducts,
  collections,
  enquiries,
  events,
  productImages,
  productVersions,
  products,
  redirects,
  siteSettings,
  testimonials,
} from "./db/schema";

const MAX_BLOB_SIZE_BYTES = 50 * 1024 * 1024;
const BACKUP_FORMAT = "ajja-backup-v2";
const ENCRYPTION_MAGIC = Buffer.from("AJBA1");

function isAllowedBlobUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    return (
      parsed.hostname === "blob.vercel-storage.com" ||
      parsed.hostname.endsWith(".public.blob.vercel-storage.com") ||
      parsed.hostname.endsWith(".blob.vercel-storage.com") ||
      parsed.hostname.endsWith(".storage.c-13.us-east-1.aws.neon.tech") ||
      parsed.hostname === "trap.invalid"
    );
  } catch {
    return false;
  }
}

function sha256(bytes: Uint8Array) {
  return createHash("sha256").update(bytes).digest("hex");
}

export async function buildBackupZip({ includeMedia = true } = {}) {
  const db = getDb();
  const [
    productRows,
    imageRows,
    categoryRows,
    collectionRows,
    linkRows,
    enquiryRows,
    quoteRows,
    settingRows,
    eventRows,
    versionRows,
    auditRows,
    redirectRows,
    adminRows,
  ] = await db.batch([
    db.select().from(products),
    db.select().from(productImages),
    db.select().from(categories),
    db.select().from(collections),
    db.select().from(collectionProducts),
    db.select().from(enquiries),
    db.select().from(testimonials),
    db.select().from(siteSettings),
    db.select().from(events),
    db.select().from(productVersions),
    db.select().from(auditLog),
    db.select().from(redirects),
    db.select().from(adminUsers),
  ] as const);

  const createdAt = new Date().toISOString();
  const mediaManifest: Record<string, unknown>[] = [];
  const files: Record<string, Uint8Array> = {
    "data.json": strToU8(
      JSON.stringify(
        {
          products: productRows,
          images: imageRows,
          categories: categoryRows,
          collections: collectionRows,
          collectionProducts: linkRows,
          enquiries: enquiryRows,
          testimonials: quoteRows,
          settings: settingRows,
          events: eventRows,
          productVersions: versionRows,
          auditLog: auditRows,
          redirects: redirectRows,
          // Credential material is deliberately not portable. A restore can
          // recreate accounts, but passwords and live sessions must be reset.
          adminUsers: adminRows.map(({ id, email, role, createdAt: adminCreatedAt }) => ({
            id,
            email,
            role,
            createdAt: adminCreatedAt,
            passwordHash: null,
          })),
        },
        null,
        2,
      ),
    ),
  };

  if (includeMedia) {
    const concurrency = 5;
    let cursor = 0;
    const imageEntries = imageRows.map((image) => ({ id: image.id, url: image.url }));

    async function worker() {
      while (cursor < imageEntries.length) {
        const currentIndex = cursor++;
        const item = imageEntries[currentIndex];
        if (!item) continue;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15_000);
        try {
          if (!isAllowedBlobUrl(item.url)) throw new Error("Image URL rejected: untrusted host or protocol.");
          const response = await fetch(item.url, { signal: controller.signal });
          if (!response.ok || !response.body) throw new Error(`Blob fetch failed with status ${response.status}`);
          const reader = response.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              received += value.byteLength;
              if (received > MAX_BLOB_SIZE_BYTES) {
                await reader.cancel();
                throw new Error("Image size exceeds maximum allowed limit.");
              }
              chunks.push(value);
            }
          }
          const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
          const buffer = new Uint8Array(totalLength);
          let offset = 0;
          for (const chunk of chunks) {
            buffer.set(chunk, offset);
            offset += chunk.length;
          }
          files[`images/${item.id}.webp`] = buffer;
          mediaManifest.push({
            id: item.id,
            url: item.url,
            file: `images/${item.id}.webp`,
            bytes: buffer.byteLength,
            sha256: sha256(buffer),
          });
        } catch (error) {
          mediaManifest.push({
            id: item.id,
            url: item.url,
            file: null,
            bytes: null,
            sha256: null,
            error: error instanceof Error ? error.message : "Photograph could not be copied.",
          });
        } finally {
          clearTimeout(timeout);
        }
      }
    }

    await Promise.all(Array.from({ length: Math.min(concurrency, imageEntries.length || 1) }, () => worker()));
  } else {
    for (const image of imageRows) mediaManifest.push({ id: image.id, url: image.url, file: null, bytes: null, sha256: null });
  }

  files["media-manifest.json"] = strToU8(JSON.stringify(mediaManifest, null, 2));
  files["manifest.json"] = strToU8(
    JSON.stringify(
      {
        format: BACKUP_FORMAT,
        createdAt,
        includesMedia: includeMedia,
        counts: {
          products: productRows.length,
          images: imageRows.length,
          categories: categoryRows.length,
          collections: collectionRows.length,
          collectionProducts: linkRows.length,
          enquiries: enquiryRows.length,
          testimonials: quoteRows.length,
          settings: settingRows.length,
          events: eventRows.length,
          productVersions: versionRows.length,
          auditLog: auditRows.length,
          redirects: redirectRows.length,
          adminUsers: adminRows.length,
        },
        excludedByDesign: {
          loginCodes: "one-time sign-in secrets are never exported",
          sessions: "live signed-in sessions are never exported",
          passwordHashes: "password hashes are redacted; reset passwords after a disaster recovery restore",
        },
      },
      null,
      2,
    ),
  );
  return { zipped: zipSync(files), createdAt };
}

export function encryptBackup(bytes: Uint8Array, secret: string) {
  const key = createHash("sha256").update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(Buffer.from(bytes)), cipher.final()]);
  return Buffer.concat([ENCRYPTION_MAGIC, iv, cipher.getAuthTag(), encrypted]);
}

export function decryptBackup(bytes: Uint8Array, secret: string) {
  const input = Buffer.from(bytes);
  if (input.subarray(0, ENCRYPTION_MAGIC.length).toString("ascii") !== "AJBA1") throw new Error("This is not an encrypted shop backup.");
  const iv = input.subarray(ENCRYPTION_MAGIC.length, ENCRYPTION_MAGIC.length + 12);
  const tag = input.subarray(ENCRYPTION_MAGIC.length + 12, ENCRYPTION_MAGIC.length + 28);
  const encrypted = input.subarray(ENCRYPTION_MAGIC.length + 28);
  const decipher = createDecipheriv("aes-256-gcm", createHash("sha256").update(secret).digest(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]);
}
