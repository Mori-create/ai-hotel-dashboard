import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { PrismaClient } from "../../lib/generated/prisma/client";
import { altFromFileName, detectImageType, MAX_PHOTO_BYTES } from "../../lib/images";
import { createStorageClient, deletePhotos, listPhotos, uploadPhoto } from "../../lib/storage-core";

// Demo hotel photos: prisma/seed/photos/<hotel key>/*.{jpg,png,webp}, sorted by
// file name (the first is the cover). They're uploaded to the photo bucket at
// demo/<hotel slug>/<file name>, so reruns overwrite the same files.
// `prisma db seed` runs from the project root.
const PHOTOS_DIR = path.join(process.cwd(), "prisma", "seed", "photos");
const EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export async function seedHotelPhotos(db: PrismaClient, hotels: { key: string; slug: string }[]) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.log("Skipping demo photos: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set");
    return;
  }
  const storage = createStorageClient(url, key);
  const ids = new Map((await db.hotel.findMany({ where: { slug: { in: hotels.map((h) => h.slug) } }, select: { id: true, slug: true } })).map((h) => [h.slug, h.id]));

  let total = 0;
  for (const hotel of hotels) {
    const hotelId = ids.get(hotel.slug);
    if (!hotelId) continue;
    const dir = path.join(PHOTOS_DIR, hotel.key);
    const files = (await readdir(dir).catch(() => [] as string[])).filter((f) => EXTENSIONS.test(f)).sort();
    const folder = `demo/${hotel.slug}`;

    const images: { url: string; alt: string; sortOrder: number }[] = [];
    const kept = new Set<string>();
    for (const file of files) {
      const bytes = new Uint8Array(await readFile(path.join(dir, file)));
      const type = detectImageType(bytes);
      if (!type || bytes.length > MAX_PHOTO_BYTES) {
        console.warn(`  skipped ${hotel.key}/${file}: ${type ? "larger than 5 MB" : "not a JPEG, PNG or WebP image"}`);
        continue;
      }
      const uploaded = await uploadPhoto(storage, `${folder}/${file}`, bytes, type, { upsert: true });
      kept.add(uploaded.path);
      images.push({ url: uploaded.url, alt: altFromFileName(file), sortOrder: images.length });
    }

    // Remove files from earlier runs that are no longer in the folder.
    const stale = (await listPhotos(storage, folder)).filter((p) => !kept.has(p));
    await deletePhotos(storage, stale);

    if (images.length > 0) await db.hotelImage.createMany({ data: images.map((img) => ({ ...img, hotelId })) });
    total += images.length;
  }
  console.log(total > 0 ? `  photos: ${total}` : "  photos: none (add images to prisma/seed/photos/<hotel>/)");
}
