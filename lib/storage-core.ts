// Supabase Storage helpers for hotel photos, without `server-only`, so the
// seed script (plain Node) can use them too. App code should import
// lib/storage.ts, which wraps these with the env-configured client.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, type PhotoType } from "./images";

export const PHOTO_BUCKET = "hotel-photos";

export type StorageClient = SupabaseClient["storage"];

export function createStorageClient(url: string, serviceRoleKey: string): StorageClient {
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } }).storage;
}

const readyBuckets = new WeakSet<StorageClient>();

/** Creates the public photo bucket the first time it's needed. */
export async function ensureBucket(storage: StorageClient) {
  if (readyBuckets.has(storage)) return;
  const { data } = await storage.getBucket(PHOTO_BUCKET);
  if (!data) {
    const { error } = await storage.createBucket(PHOTO_BUCKET, {
      public: true,
      fileSizeLimit: MAX_PHOTO_BYTES,
      allowedMimeTypes: Object.keys(PHOTO_TYPES),
    });
    // Another request may have created it in the meantime.
    if (error && !/already exists/i.test(error.message)) throw new Error(`Couldn't create the photo bucket: ${error.message}`);
  }
  readyBuckets.add(storage);
}

/** Uploads a photo and returns its storage path and public URL. */
export async function uploadPhoto(
  storage: StorageClient,
  path: string,
  body: Uint8Array,
  type: PhotoType,
  { upsert = false }: { upsert?: boolean } = {},
) {
  await ensureBucket(storage);
  const bucket = storage.from(PHOTO_BUCKET);
  const { error } = await bucket.upload(path, body, { contentType: type, cacheControl: "31536000", upsert });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return { path, url: bucket.getPublicUrl(path).data.publicUrl };
}

/** Paths of the files directly inside a folder of the bucket, e.g. "demo/old-town-inn-kyoto". */
export async function listPhotos(storage: StorageClient, folder: string) {
  await ensureBucket(storage);
  const { data, error } = await storage.from(PHOTO_BUCKET).list(folder, { limit: 1000 });
  if (error) throw new Error(`Couldn't list photos: ${error.message}`);
  // Folders come back as entries without an id.
  return data.filter((f) => f.id !== null).map((f) => `${folder}/${f.name}`);
}

export async function deletePhotos(storage: StorageClient, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await storage.from(PHOTO_BUCKET).remove(paths);
  if (error) throw new Error(`Couldn't delete photos: ${error.message}`);
}

/** The storage path of a photo from its public URL, if it's one of ours. */
export function photoPathFromUrl(url: string) {
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}
