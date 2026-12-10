import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MAX_PHOTO_BYTES, PHOTO_TYPES, type PhotoType } from "@/lib/images";

// Hotel photos live in a public Supabase Storage bucket. Uploads go through
// server actions using the service-role key, which never reaches the browser.
export const PHOTO_BUCKET = "hotel-photos";

let client: SupabaseClient | undefined;

export function isStorageConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function storage() {
  if (!isStorageConfigured()) throw new Error("Photo storage isn't configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  client ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client.storage;
}

let bucketReady = false;

/** Creates the public photo bucket the first time it's needed. */
async function ensureBucket() {
  if (bucketReady) return;
  const s = storage();
  const { data } = await s.getBucket(PHOTO_BUCKET);
  if (!data) {
    const { error } = await s.createBucket(PHOTO_BUCKET, {
      public: true,
      fileSizeLimit: MAX_PHOTO_BYTES,
      allowedMimeTypes: Object.keys(PHOTO_TYPES),
    });
    // Another request may have created it in the meantime.
    if (error && !/already exists/i.test(error.message)) throw new Error(`Couldn't create the photo bucket: ${error.message}`);
  }
  bucketReady = true;
}

/** Uploads a photo and returns its storage path and public URL. */
export async function uploadPhoto(path: string, body: Uint8Array, type: PhotoType) {
  await ensureBucket();
  const s = storage().from(PHOTO_BUCKET);
  const { error } = await s.upload(path, body, { contentType: type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return { path, url: s.getPublicUrl(path).data.publicUrl };
}

/** The storage path of a photo from its public URL, if it's one of ours. */
export function photoPathFromUrl(url: string) {
  const marker = `/storage/v1/object/public/${PHOTO_BUCKET}/`;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}

export async function deletePhotos(paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await storage().from(PHOTO_BUCKET).remove(paths);
  if (error) throw new Error(`Couldn't delete photos: ${error.message}`);
}
