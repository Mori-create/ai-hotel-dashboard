import "server-only";
import type { PhotoType } from "@/lib/images";
import * as core from "@/lib/storage-core";

// Hotel photos live in a public Supabase Storage bucket. Uploads go through
// server actions using the service-role key, which never reaches the browser.
// The logic is in lib/storage-core.ts so the seed can share it.
export { PHOTO_BUCKET, photoPathFromUrl } from "@/lib/storage-core";

let client: core.StorageClient | undefined;

export function isStorageConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function storage() {
  if (!isStorageConfigured()) throw new Error("Photo storage isn't configured (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  client ??= core.createStorageClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
  return client;
}

export function uploadPhoto(path: string, body: Uint8Array, type: PhotoType) {
  return core.uploadPhoto(storage(), path, body, type);
}

export function deletePhotos(paths: string[]) {
  return core.deletePhotos(storage(), paths);
}
