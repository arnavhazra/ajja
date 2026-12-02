// One-time migration from blocked Vercel Blob URLs to Neon Object Storage.
// Downloads the best cached optimized copy from the production image optimizer,
// stores it in the public Neon bucket, then repoint every database reference.
import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

const required = ["DATABASE_URL", "AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY", "AWS_ENDPOINT_URL_S3"];
for (const key of required) {
  if (!process.env[key]) throw new Error(`${key} is missing`);
}

const baseUrl = (process.env.MIGRATION_IMAGE_BASE || "https://megele.art").replace(/\/$/, "");
const bucket = process.env.NEON_MEDIA_BUCKET || "ajja-media";
const endpoint = process.env.AWS_ENDPOINT_URL_S3.replace(/\/$/, "");
const sql = neon(process.env.DATABASE_URL);
const s3 = new S3Client({ region: process.env.AWS_REGION || "us-east-1", endpoint, forcePathStyle: true });

const encodeKey = (key) => key.split("/").map(encodeURIComponent).join("/");
const objectUrl = (key) => `${endpoint}/${bucket}/${encodeKey(key)}`;

function replaceDeep(value, replacements) {
  if (typeof value === "string") return replacements.get(value) ?? value;
  if (Array.isArray(value)) return value.map((item) => replaceDeep(item, replacements));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, replaceDeep(item, replacements)]));
  }
  return value;
}

async function downloadImage(url) {
  const optimized = new URL(`${baseUrl}/_next/image`);
  optimized.searchParams.set("url", url);
  optimized.searchParams.set("w", "3840");
  optimized.searchParams.set("q", "75");
  const response = await fetch(optimized, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`optimizer status ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!bytes.length) throw new Error("optimizer returned an empty file");
  return bytes;
}

const urls = new Set();
for (const row of await sql`select url from product_images where url like '%blob.vercel-storage.com%'`) urls.add(row.url);
for (const row of await sql`select image_url as url from categories where image_url like '%blob.vercel-storage.com%'`) urls.add(row.url);
for (const row of await sql`select image_url as url from collections where image_url like '%blob.vercel-storage.com%'`) urls.add(row.url);
for (const row of await sql`select photo_url as url from testimonials where photo_url like '%blob.vercel-storage.com%'`) urls.add(row.url);
for (const row of await sql`select value from site_settings`) {
  const text = JSON.stringify(row.value);
  for (const match of text.matchAll(/https:\/\/[^"\\]+\.blob\.vercel-storage\.com[^"\\]*/g)) urls.add(match[0].replaceAll("\\u0026", "&"));
}

console.log(`migrating ${urls.size} image URLs`);
const replacements = new Map();
let failed = 0;
for (const url of urls) {
  try {
    const bytes = await downloadImage(url);
    const hash = createHash("sha256").update(bytes).digest("hex");
    const key = `migrated/${hash}.webp`;
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: bytes,
        ContentType: "image/webp",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
    replacements.set(url, objectUrl(key));
    console.log(`ok ${url.split("/").pop()}`);
  } catch (error) {
    failed += 1;
    console.error(`failed ${url.split("/").pop()}: ${error instanceof Error ? error.message : "unknown"}`);
  }
}

if (!replacements.size) {
  console.log(failed ? "migration failed for every URL" : "nothing to migrate");
  process.exit(failed ? 1 : 0);
}

for (const [oldUrl, newUrl] of replacements) {
  await sql`update product_images set url = ${newUrl} where url = ${oldUrl}`;
  await sql`update categories set image_url = ${newUrl} where image_url = ${oldUrl}`;
  await sql`update collections set image_url = ${newUrl} where image_url = ${oldUrl}`;
  await sql`update testimonials set photo_url = ${newUrl} where photo_url = ${oldUrl}`;
}

for (const row of await sql`select key, value from site_settings`) {
  const next = replaceDeep(row.value, replacements);
  if (JSON.stringify(next) !== JSON.stringify(row.value)) await sql`update site_settings set value = ${JSON.stringify(next)}::jsonb, updated_at = now() where key = ${row.key}`;
}
for (const row of await sql`select id, snapshot from product_versions where snapshot::text like '%blob.vercel-storage.com%'`) {
  const next = replaceDeep(row.snapshot, replacements);
  if (JSON.stringify(next) !== JSON.stringify(row.snapshot)) await sql`update product_versions set snapshot = ${JSON.stringify(next)}::jsonb where id = ${row.id}`;
}

console.log(`migrated ${replacements.size} URLs; failed ${failed}`);
process.exit(failed ? 1 : 0);
