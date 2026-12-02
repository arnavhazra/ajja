import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const MEDIA_BUCKET = process.env.NEON_MEDIA_BUCKET || "ajja-media";
const BACKUP_BUCKET = process.env.NEON_BACKUP_BUCKET || "ajja-backups";

export type StoredObject = {
  key: string;
  url: string;
  size: number;
  uploadedAt: Date;
};

function mockOrigin() {
  return process.env.E2E_BLOB_API_URL?.replace(/\/$/, "") ?? "";
}

function endpoint() {
  const value = process.env.AWS_ENDPOINT_URL_S3?.replace(/\/$/, "") ?? "";
  if (!value && !mockOrigin()) throw new Error("Neon object storage is not configured.");
  return value;
}

function client() {
  return new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    endpoint: endpoint(),
    forcePathStyle: true,
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
}

function encodeKey(key: string) {
  return key.split("/").map(encodeURIComponent).join("/");
}

export function storageUrl(key: string, bucket = MEDIA_BUCKET) {
  const mock = mockOrigin();
  if (mock) return `${mock}/${encodeKey(key)}`;
  return `${endpoint()}/${bucket}/${encodeKey(key)}`;
}

export function isStorageUrl(url: string) {
  try {
    const parsed = new URL(url);
    const mock = mockOrigin();
    if (mock && url.startsWith(`${mock}/`)) return true;
    if (parsed.hostname.endsWith(".public.blob.vercel-storage.com")) return true;
    const base = endpoint();
    return Boolean(base && url.startsWith(`${base}/`));
  } catch {
    return false;
  }
}

function keyFromUrl(url: string, bucket = MEDIA_BUCKET) {
  const mock = mockOrigin();
  if (mock && url.startsWith(`${mock}/`)) return decodeURIComponent(url.slice(mock.length + 1));
  const base = endpoint();
  const prefix = `${base}/${bucket}/`;
  if (base && url.startsWith(prefix)) return decodeURIComponent(url.slice(prefix.length));
  return "";
}

export async function putStorageObject(key: string, bytes: Buffer | Uint8Array, contentType: string, bucket = MEDIA_BUCKET) {
  const mock = mockOrigin();
  if (mock) {
    const copy = Buffer.from(bytes);
    const body = copy.buffer.slice(copy.byteOffset, copy.byteOffset + copy.byteLength) as ArrayBuffer;
    const response = await fetch(`${mock}/?pathname=${encodeURIComponent(key)}`, {
      method: "PUT",
      headers: { "content-type": contentType },
      body,
    });
    if (!response.ok) throw new Error("The test photograph store did not accept the file.");
  } else {
    await client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: bytes,
        ContentType: contentType,
        CacheControl: bucket === MEDIA_BUCKET ? "public, max-age=31536000, immutable" : "private, no-store",
      }),
    );
  }
  return { key, url: storageUrl(key, bucket), size: bytes.byteLength };
}

export async function createUploadUrl(pathname: string, contentType: string) {
  const key = pathname.replace(/^\/+/, "");
  const publicUrl = storageUrl(key);
  const mock = mockOrigin();
  if (mock) return { uploadUrl: publicUrl, publicUrl, key };
  const uploadUrl = await getSignedUrl(
    client(),
    new PutObjectCommand({ Bucket: MEDIA_BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 600 },
  );
  return { uploadUrl, publicUrl, key };
}

export async function listStorageObjects(prefix: string, bucket = BACKUP_BUCKET, limit = 1000): Promise<StoredObject[]> {
  const mock = mockOrigin();
  if (mock) {
    const response = await fetch(`${mock}/?prefix=${encodeURIComponent(prefix)}&limit=${limit}`);
    if (!response.ok) return [];
    const body = (await response.json()) as { blobs?: { pathname: string; url: string; size: number; uploadedAt: string }[] };
    return (body.blobs ?? []).map((item) => ({ key: item.pathname, url: item.url, size: item.size, uploadedAt: new Date(item.uploadedAt) }));
  }

  const objects: StoredObject[] = [];
  let continuationToken: string | undefined;
  do {
    const page = await client().send(
      new ListObjectsV2Command({ Bucket: bucket, Prefix: prefix, ContinuationToken: continuationToken, MaxKeys: Math.min(1000, limit - objects.length) }),
    );
    for (const item of page.Contents ?? []) {
      if (!item.Key) continue;
      objects.push({ key: item.Key, url: storageUrl(item.Key, bucket), size: item.Size ?? 0, uploadedAt: item.LastModified ?? new Date(0) });
    }
    continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (continuationToken && objects.length < limit);
  return objects.slice(0, limit);
}

export async function getStorageObjectBytes(key: string, bucket = BACKUP_BUCKET) {
  const mock = mockOrigin();
  if (mock) {
    const response = await fetch(storageUrl(key, bucket));
    if (!response.ok) throw new Error("The backup copy could not be downloaded.");
    return new Uint8Array(await response.arrayBuffer());
  }
  const result = await client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!result.Body) throw new Error("The backup copy could not be downloaded.");
  return result.Body.transformToByteArray();
}

export async function deleteStorageObjectByUrl(url: string, bucket = MEDIA_BUCKET) {
  const key = keyFromUrl(url, bucket);
  if (!key) return;
  const mock = mockOrigin();
  if (mock) {
    await fetch(`${mock}/delete`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ urls: [url] }),
    }).catch(() => undefined);
    return;
  }
  await client().send(new DeleteObjectCommand({ Bucket: bucket, Key: key })).catch(() => undefined);
}
