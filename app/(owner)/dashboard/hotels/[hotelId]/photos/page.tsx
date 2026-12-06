import type { Metadata } from "next";
import Image from "next/image";
import { ImageOff } from "lucide-react";
import { ActionForm, Field } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/hotel-access";
import { MAX_PHOTO_BYTES, MAX_PHOTOS_PER_HOTEL, MAX_PHOTOS_PER_UPLOAD, PHOTO_TYPES } from "@/lib/images";
import { isStorageConfigured } from "@/lib/storage";
import { deletePhoto, movePhoto, updatePhotoAlt, uploadPhotos } from "../../actions/photos";

export const metadata: Metadata = { title: "Photos" };
export const instant = false;

export default async function PhotosPage({ params }: PageProps<"/dashboard/hotels/[hotelId]/photos">) {
  const { hotelId } = await params;
  const { canEdit } = await getHotelAccess(hotelId);
  const photos = await db.hotelImage.findMany({ where: { hotelId }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const storageReady = isStorageConfigured();

  return (
    <div className="grid gap-6">
      {canEdit && !storageReady && (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Photo storage isn&apos;t set up: add <code>SUPABASE_URL</code> and <code>SUPABASE_SERVICE_ROLE_KEY</code> to the environment.
        </p>
      )}
      {canEdit && storageReady && photos.length < MAX_PHOTOS_PER_HOTEL && (
        <ActionForm action={uploadPhotos.bind(null, hotelId)} submitLabel="Upload" pendingLabel="Uploading…" resetOnSuccess className="max-w-xl" aria-label="Upload photos">
          <Field
            name="photos"
            label="Add photos"
            hint={`JPEG, PNG or WebP, up to ${MAX_PHOTO_BYTES / 1024 / 1024} MB each and ${MAX_PHOTOS_PER_UPLOAD} at a time. The first photo is the cover.`}
          >
            <Input id="photos" name="photos" type="file" multiple required accept={Object.keys(PHOTO_TYPES).join(",")} />
          </Field>
        </ActionForm>
      )}

      {photos.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed py-12 text-muted-foreground">
          <ImageOff className="size-6" aria-hidden />
          No photos yet.
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Photos">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <Card className="pt-0">
                <div className="relative aspect-[4/3] bg-muted">
                  <Image src={photo.url} alt={photo.alt ?? ""} fill sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" className="object-cover" />
                  {i === 0 && <Badge className="absolute top-2 left-2">Cover</Badge>}
                </div>
                <CardContent className="grid gap-3">
                  <ActionForm action={updatePhotoAlt.bind(null, hotelId, photo.id)} submitLabel="Save" submitVariant="outline" disabled={!canEdit} className="gap-2" aria-label={`Photo ${i + 1} description`}>
                    <Field name="alt" label="Description" htmlFor={`alt-${photo.id}`}>
                      <Input id={`alt-${photo.id}`} name="alt" defaultValue={photo.alt ?? ""} maxLength={200} placeholder="e.g. Pool at sunset" />
                    </Field>
                  </ActionForm>
                  {canEdit && (
                    <div className="flex flex-wrap items-center gap-1">
                      {i > 0 && (
                        <ActionForm action={movePhoto.bind(null, hotelId, photo.id, -1)} submitLabel="Move earlier" submitVariant="ghost" pendingLabel="…" />
                      )}
                      {i < photos.length - 1 && (
                        <ActionForm action={movePhoto.bind(null, hotelId, photo.id, 1)} submitLabel="Move later" submitVariant="ghost" pendingLabel="…" />
                      )}
                      <ActionForm
                        action={deletePhoto.bind(null, hotelId, photo.id)}
                        submitLabel="Delete"
                        submitVariant="ghost"
                        pendingLabel="Deleting…"
                        confirm="Delete this photo?"
                        footerClassName="ml-auto"
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
