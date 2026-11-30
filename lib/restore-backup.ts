import "server-only";

import { put } from "@vercel/blob";
import { eq, gt, lte } from "drizzle-orm";
import { strFromU8, unzipSync } from "fflate";
import { getDb } from "./db";
import {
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

type Row = Record<string, unknown>;
type BackupData = Record<string, unknown>;
type MediaItem = { url?: unknown; file?: unknown };

const CORE_TABLES = [
  "products",
  "images",
  "categories",
  "collections",
  "collectionProducts",
  "enquiries",
  "testimonials",
  "settings",
] as const;

function rowsOf(data: BackupData, key: string): Row[] {
  const value = data[key];
  if (!Array.isArray(value)) throw new Error(`Backup table ${key} is missing.`);
  return value.filter((row): row is Row => Boolean(row) && typeof row === "object" && !Array.isArray(row));
}

function reviveDates<T extends Row>(rows: T[]): T[] {
  return rows.map((row) => {
    const next: Row = { ...row };
    for (const [key, value] of Object.entries(next)) {
      if ((key.endsWith("At") || key === "lockedUntil") && typeof value === "string" && value) {
        const date = new Date(value);
        if (!Number.isNaN(date.getTime())) next[key] = date;
      }
    }
    return next as T;
  });
}

function replaceUrls(value: unknown, urlMap: Map<string, string>): unknown {
  if (typeof value === "string") return urlMap.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => replaceUrls(item, urlMap));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Row).map(([key, item]) => [key, replaceUrls(item, urlMap)]));
  }
  return value;
}

function patchRows<T extends Row>(rows: T[], urlMap: Map<string, string>): T[] {
  return rows.map((row) => reviveDates([replaceUrls(row, urlMap) as Row])[0] as T);
}

async function urlWorks(url: string) {
  try {
    const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(5000) });
    return response.ok;
  } catch {
    return false;
  }
}

async function buildUrlMap(entries: Record<string, Uint8Array>, manifest: MediaItem[]) {
  const urlMap = new Map<string, string>();
  const missing: string[] = [];
  const jobs = manifest.filter((item): item is { url: string; file: string } => typeof item.url === "string" && typeof item.file === "string");
  let cursor = 0;

  async function worker() {
    while (cursor < jobs.length) {
      const item = jobs[cursor++];
      if (!item) continue;
      if (await urlWorks(item.url)) continue;
      const bytes = entries[item.file];
      if (!bytes) {
        missing.push(item.url);
        continue;
      }
      const blob = await put(`restored/${crypto.randomUUID()}.webp`, Buffer.from(bytes), {
        access: "public",
        contentType: "image/webp",
        addRandomSuffix: false,
      });
      urlMap.set(item.url, blob.url);
    }
  }

  await Promise.all(Array.from({ length: Math.min(3, jobs.length || 1) }, () => worker()));
  return { urlMap, missing };
}

export async function restoreBackupBytes(bytes: Uint8Array) {
  const entries = unzipSync(bytes);
  if (!entries["data.json"]) throw new Error("data.json is missing; this is not a shop backup.");
  const data = JSON.parse(strFromU8(entries["data.json"])) as BackupData;
  for (const key of CORE_TABLES) {
    if (!Array.isArray(data[key])) throw new Error(`Backup table ${key} is missing.`);
  }

  const manifest = entries["media-manifest.json"] ? (JSON.parse(strFromU8(entries["media-manifest.json"])) as MediaItem[]) : [];
  const backupInfo = entries["manifest.json"] ? (JSON.parse(strFromU8(entries["manifest.json"])) as { createdAt?: unknown }) : {};
  const backupTime = typeof backupInfo.createdAt === "string" ? Date.parse(backupInfo.createdAt) : Number.NaN;
  if (!Number.isFinite(backupTime)) throw new Error("manifest.json does not say when this backup was made.");
  const backupCreatedAt = new Date(backupTime);
  const { urlMap, missing } = await buildUrlMap(entries, manifest);

  const categoryRows = patchRows(rowsOf(data, "categories"), urlMap);
  const productRows = patchRows(rowsOf(data, "products"), urlMap);
  const imageRows = patchRows(rowsOf(data, "images"), urlMap);
  const collectionRows = patchRows(rowsOf(data, "collections"), urlMap);
  const linkRows = patchRows(rowsOf(data, "collectionProducts"), urlMap);
  const enquiryRows = patchRows(rowsOf(data, "enquiries"), urlMap);
  const quoteRows = patchRows(rowsOf(data, "testimonials"), urlMap);
  const settingRows = patchRows(rowsOf(data, "settings"), urlMap);
  const eventRows = patchRows(rowsOf(data, "events"), urlMap);
  const versionRows = patchRows(rowsOf(data, "productVersions"), urlMap);
  const redirectRows = patchRows(rowsOf(data, "redirects"), urlMap);

  const db = getDb();
  const newerEnquiryLinks = await db
    .select({ id: enquiries.id, productId: enquiries.productId })
    .from(enquiries)
    .where(gt(enquiries.createdAt, backupCreatedAt));
  const restoredProductIds = new Set(productRows.map((row) => String(row.id)));
  const writes = [
    db.delete(collectionProducts),
    db.delete(productImages),
    db.delete(productVersions),
    db.delete(enquiries).where(lte(enquiries.createdAt, backupCreatedAt)),
    db.delete(events),
    db.delete(products),
    db.delete(categories),
    db.delete(collections),
    db.delete(testimonials),
    db.delete(redirects),
    db.delete(siteSettings),
  ];
  if (categoryRows.length) writes.push(db.insert(categories).values(categoryRows as (typeof categories.$inferInsert)[]) as never);
  if (collectionRows.length) writes.push(db.insert(collections).values(collectionRows as (typeof collections.$inferInsert)[]) as never);
  if (productRows.length) writes.push(db.insert(products).values(productRows as (typeof products.$inferInsert)[]) as never);
  for (const link of newerEnquiryLinks) {
    if (link.productId && restoredProductIds.has(link.productId)) {
      writes.push(db.update(enquiries).set({ productId: link.productId }).where(eq(enquiries.id, link.id)) as never);
    }
  }
  if (imageRows.length) writes.push(db.insert(productImages).values(imageRows as (typeof productImages.$inferInsert)[]) as never);
  if (linkRows.length) writes.push(db.insert(collectionProducts).values(linkRows as (typeof collectionProducts.$inferInsert)[]) as never);
  if (quoteRows.length) writes.push(db.insert(testimonials).values(quoteRows as (typeof testimonials.$inferInsert)[]) as never);
  if (enquiryRows.length) writes.push(db.insert(enquiries).values(enquiryRows as (typeof enquiries.$inferInsert)[]) as never);
  if (settingRows.length) writes.push(db.insert(siteSettings).values(settingRows as (typeof siteSettings.$inferInsert)[]) as never);
  if (redirectRows.length) writes.push(db.insert(redirects).values(redirectRows as (typeof redirects.$inferInsert)[]) as never);
  if (versionRows.length) writes.push(db.insert(productVersions).values(versionRows as (typeof productVersions.$inferInsert)[]) as never);
  for (let start = 0; start < eventRows.length; start += 500) {
    writes.push(db.insert(events).values(eventRows.slice(start, start + 500) as (typeof events.$inferInsert)[]) as never);
  }

  await db.batch(writes as never);
  return {
    counts: {
      products: productRows.length,
      images: imageRows.length,
      categories: categoryRows.length,
      collections: collectionRows.length,
      enquiries: enquiryRows.length,
    },
    mediaReuploaded: urlMap.size,
    mediaMissing: missing.length,
  };
}
