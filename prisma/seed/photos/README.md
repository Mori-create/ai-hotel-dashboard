# Demo hotel photos

`npm run db:seed` uploads the images in these folders to Supabase Storage
(bucket `hotel-photos`, path `demo/<hotel slug>/<file name>`) and attaches them
to the demo hotels. It needs `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in
`.env`; without them, or with an empty folder, the hotel just has no photos.

| Folder | Hotel |
|---|---|
| `harbourline/` | Harbourline Hotel, Sydney |
| `coralbay/` | Coral Bay Resort, Bali |
| `kyoto/` | Old Town Inn, Kyoto |
| `midtown/` | Midtown Loft Hotel, New York |
| `alpine/` | Alpine Lodge, Queenstown |
| `lisbon/` | Seaside Guesthouse, Lisbon |

- JPEG, PNG or WebP, at most 5 MB (aim for under ~500 KB to keep the repo small).
- Files are used in name order and the first is the cover. The name becomes the
  description: `01-pool-at-sunset.jpg` → "Pool at sunset".
- Only use images you're free to use (e.g. Unsplash or Pexels licence). Note the
  sources in `CREDITS.md`.
