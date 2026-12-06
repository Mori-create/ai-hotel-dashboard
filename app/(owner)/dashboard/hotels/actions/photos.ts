"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/forms";
import { db } from "@/lib/db";
import { getHotelEditAccess } from "@/lib/hotel-access";
import { detectImageType, MAX_PHOTO_BYTES, MAX_PHOTOS_PER_HOTEL, MAX_PHOTOS_PER_UPLOAD, PHOTO_TYPES } from "@/lib/images";
import { deletePhotos, isStorageConfigured, photoPathFromUrl, uploadPhoto } from "@/lib/storage";
import { photoAltSchema } from "@/lib/validation/listings";

const NO_ACCESS: ActionState = { error: "You don't have permission to change this hotel." };
const mb = (bytes: number) => `${Math.round(bytes / 1024 / 1024)} MB`;

function revalidatePhotos(hotelId: string) {
  revalidatePath(`/dashboard/hotels/${hotelId}`, "layout");
  revalidatePath("/dashboard");
}

export async function uploadPhotos(hotelId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  if (!isStorageConfigured()) return { error: "Photo storage isn't set up yet. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to .env." };

  const files = formData.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return { fieldErrors: { photos: ["Choose at least one photo."] } };
  if (files.length > MAX_PHOTOS_PER_UPLOAD) return { fieldErrors: { photos: [`Upload at most ${MAX_PHOTOS_PER_UPLOAD} photos at a time.`] } };

  const existing = await db.hotelImage.aggregate({ where: { hotelId }, _count: { _all: true }, _max: { sortOrder: true } });
  if (existing._count._all + files.length > MAX_PHOTOS_PER_HOTEL) {
    return { fieldErrors: { photos: [`A hotel can have at most ${MAX_PHOTOS_PER_HOTEL} photos.`] } };
  }

  // Check every file before uploading any of them.
  const checked = [];
  for (const file of files) {
    if (file.size > MAX_PHOTO_BYTES) return { fieldErrors: { photos: [`${file.name} is larger than ${mb(MAX_PHOTO_BYTES)}.`] } };
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = detectImageType(bytes);
    if (!type) return { fieldErrors: { photos: [`${file.name} isn't a JPEG, PNG or WebP image.`] } };
    checked.push({ bytes, type, alt: file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").slice(0, 200) });
  }

  let sortOrder = (existing._max.sortOrder ?? -1) + 1;
  const uploaded: { url: string; alt: string; sortOrder: number }[] = [];
  try {
    for (const photo of checked) {
      const { url } = await uploadPhoto(`${hotelId}/${randomUUID()}.${PHOTO_TYPES[photo.type]}`, photo.bytes, photo.type);
      uploaded.push({ url, alt: photo.alt, sortOrder: sortOrder++ });
    }
    await db.hotelImage.createMany({ data: uploaded.map((u) => ({ ...u, hotelId })) });
  } catch (e) {
    // Don't leave orphaned files behind if a later upload or the insert failed.
    const paths = uploaded.map((u) => photoPathFromUrl(u.url)).filter((p): p is string => p !== null);
    await deletePhotos(paths).catch(() => {});
    console.error(e);
    return { error: "Upload failed. Please try again." };
  }

  revalidatePhotos(hotelId);
  return { ok: `Uploaded ${uploaded.length} photo${uploaded.length === 1 ? "" : "s"}.`, at: Date.now() };
}

export async function updatePhotoAlt(hotelId: string, imageId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const parsed = photoAltSchema.safeParse({ alt: formData.get("alt") ?? "" });
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const { count } = await db.hotelImage.updateMany({ where: { id: imageId, hotelId }, data: { alt: parsed.data.alt ?? null } });
  if (count === 0) return { error: "Photo not found." };
  revalidatePhotos(hotelId);
  return { ok: "Saved.", at: Date.now() };
}

/** Moves a photo one place earlier (-1) or later (+1). The first photo is the cover. */
export async function movePhoto(hotelId: string, imageId: string, direction: -1 | 1): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;

  const images = await db.hotelImage.findMany({ where: { hotelId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }], select: { id: true } });
  const i = images.findIndex((img) => img.id === imageId);
  const j = i + direction;
  if (i === -1 || j < 0 || j >= images.length) return undefined;

  [images[i], images[j]] = [images[j], images[i]];
  // Renumber everything, which also repairs any duplicate sort orders.
  await db.$transaction(images.map((img, sortOrder) => db.hotelImage.update({ where: { id: img.id }, data: { sortOrder } })));
  revalidatePhotos(hotelId);
  return undefined;
}

export async function deletePhoto(hotelId: string, imageId: string): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const image = await db.hotelImage.findFirst({ where: { id: imageId, hotelId }, select: { id: true, url: true } });
  if (!image) return { error: "Photo not found." };

  await db.hotelImage.delete({ where: { id: image.id } });
  const path = photoPathFromUrl(image.url);
  if (path && isStorageConfigured()) {
    // The row is gone either way; a leftover file is harmless, so just log it.
    await deletePhotos([path]).catch((e) => console.error(e));
  }
  revalidatePhotos(hotelId);
  return { ok: "Photo deleted.", at: Date.now() };
}
