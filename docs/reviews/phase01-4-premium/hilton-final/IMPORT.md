# Owner-approved hotel photo intake

## Status and boundary

The initial generated manifest is empty (`{}`). No hotel photograph is presumed approved, and the importer never retrieves images from the internet, a hotel website, a CDN or any other remote service. An empty slot returns `null` from `getApprovedHotelPhoto`; its consumer must use the existing neutral fallback. A slot name does not prove venue identity or affiliation.

The owner must supply the original local file, confirm that it really depicts the intended venue or subject, and verify that permission covers the proposed use. A filename, screenshot of a public webpage, public availability or a generic hotel logo does not constitute approval. The importer validates the supplied approval record and exact file hash; it cannot authenticate the person granting rights or independently establish permission.

Two explicit approval scopes are supported:

- `jiwar-private-presentation`: private/local presentation only. Do not publish, deploy, distribute or export a site/archive containing these photos without separate appropriate approval.
- `jiwar-public-web`: use on the public JIWAR website is explicitly authorized by the rights holder.

The `public` directory is a Vite asset directory, not an access-control mechanism. A build can contain private-presentation photos. Keep any such build, project archive and preview server private. This importer does not grant permission or enforce distribution restrictions after files are imported.

## Prepare an owner-controlled intake directory

1. Place approved originals and an `approvals.json` file in a local folder outside the project's `public` directory. No network shares, URLs, symbolic links or junctions are accepted. The filenames in the approval file are relative to this folder and must remain inside it.
2. Calculate each original file's SHA-256, for example in PowerShell:

   ```powershell
   Get-FileHash -Algorithm SHA256 -LiteralPath 'D:\HotelPhotoIntake\hero.jpg'
   ```

3. Have the authorized human reviewer verify the exact file (including its hash), intended slot, permission scope, credit if required, bilingual alt text and desktop/mobile focal points. Record the approval in the following schema. Use a non-sensitive approval reference and approver identifier, since audit metadata is included in the generated manifest and may be bundled in the frontend. Do not include personal contact details, private email text, credentials or confidential documents.

   ```json
   {
     "photos": [
       {
         "slot": "hero",
         "file": "hero.jpg",
         "sourceSha256": "<64 hexadecimal characters from Get-FileHash>",
         "approval": {
           "status": "approved",
           "scope": "jiwar-private-presentation",
           "approvedBy": "<authorized approver role or non-sensitive identifier>",
           "reference": "<reference to actual approval evidence>",
           "approvedAt": "<YYYY-MM-DD>"
         },
         "alt": {
           "en": "<accurate English description of the approved photograph>",
           "ar": "<accurate Arabic description of the approved photograph>"
         },
         "position": "50% 50%",
         "positionMobile": "50% 50%",
         "credit": "<optional approved credit, if required>"
       }
     ]
   }
   ```

   This is a schema example, not an approval or a real venue description. Replace every placeholder with verified information. Omit the optional `credit` field if it is not applicable. Each slot may occur once in an intake batch.

## Supported slots and quality

| Slot | Intended visual |
| --- | --- |
| `hero` | Main resort exterior or landscape |
| `arrival` | Arrival, lobby or reception |
| `guest-home` | Guest-facing resort welcome |
| `accommodation` | Actual room or accommodation |
| `dining-bacchus` | Approved image for that specific dining venue |
| `dining-spectrum` | Approved image for that specific dining venue |
| `beach-bar` | Approved beach bar photo |
| `spa` | Spa or wellness |
| `beach` | Beach and shoreline |
| `pool` | Pool facilities |
| `family` | Family-friendly facilities |
| `events` | Events or meeting facilities |
| `hotel-services` | Appropriate hotel service image |

Use actual single-frame JPEG, PNG or WebP originals, at least 1920 px wide and 960 px high after EXIF orientation. The importer validates bytes with Pillow, rejects corrupt/animated/transparent files, caps inputs at 40 MiB and 48 megapixels, and never upscales the original. These are technical minimums; a human must still review composition, authenticity, sharpness and whether a photograph has been artificially enlarged. Prefer high-quality landscape originals for wide surfaces. Both positions are CSS object-position percentages (0–100%, x then y); the importer does not crop the original.

The three output WebPs are 640, 1280 and 1920 px wide, retain the oriented source aspect ratio to the nearest pixel, use a color-managed RGB conversion for embedded ICC profiles, and omit source metadata such as EXIF/GPS. Untagged CMYK is rejected. The importer verifies every encoded format and dimension, and records SHA-256 and byte size for each variant.

## Run locally

Requires Python 3.10+ and a working Pillow installation with WebP encoding. No dependencies are fetched by this script.

From the project root (Windows example):

```powershell
python scripts/import-approved-hotel-assets.py --source-dir 'D:\HotelPhotoIntake' --dry-run
```

The default mode is dry-run even when neither mode flag is supplied. All variants are encoded in memory and the proposed manifest records are printed as JSON. Nothing is written to `public` or the manifest. Review the approval, bilingual descriptions, crop positions, dimensions and hashes before proceeding.

Only after that review:

```powershell
python scripts/import-approved-hotel-assets.py --source-dir 'D:\HotelPhotoIntake' --apply
```

The only persistent write destinations are `public/images/hilton-approved/` and `src/lib/hotel-photos.generated.json`. Variant filenames are immutable and contain their full output SHA-256. Existing slots are merged; a different mapping for an existing slot requires `--replace` and a fresh explicit approval. The importer rejects inconsistent existing manifest entries/altered derivatives and writes the manifest atomically after preparing all new variants. Run only one import at a time.

Replacing a mapping is not revocation of prior approval; previous content-addressed derivatives are not deleted automatically. If permission is withdrawn, the owner must remove the affected manifest entry and all associated derivatives from the repository and distribution copies, and rebuild; do not leave revoked photos in the static asset directory. Do not manually add unapproved files to the approved output directory.

## Runtime use

```ts
import { getApprovedHotelPhoto } from '@/lib/hotel-photos';

const photo = getApprovedHotelPhoto('hero');
// null until approved; otherwise: photo.src, photo.srcSet, photo.alt.en/ar,
// photo.position, photo.positionMobile, photo.width, photo.height, photo.credit
```

`src` is the 1280 px variant, `srcSet` lists all three width descriptors, and `width`/`height` are the actual dimensions of the 1920 px variant. Consumers choose appropriate responsive `sizes` and apply desktop/mobile focal points. The manifest preserves approval scope, human approval reference, source SHA-256, decoded format/dimensions and output SHA-256/size. A human should review actual image rendering in both themes and mobile/desktop layouts after each real import.

## Intake verification (2026-12-04)

Verified with Python 3.12 and Pillow 13.0.0 with WebP support: dry-run using temporary synthetic JPEG and PNG files outside the project public directory; both approval scopes; EXIF orientation; proportional 640/1280/1920 outputs and content-addressed hashes. Rejection checks passed for pending approval, missing evidence reference, incorrect original hash, path traversal, unsupported scope, invalid focal point, undersized source and corrupt image bytes. TypeScript typecheck and scoped ESLint passed.

All synthetic test inputs were removed with their temporary directories. The generated manifest remained byte-for-byte unchanged and empty; no synthetic or other approved photo was published. A real import, human rights review and rendered-photo verification remain pending owner-supplied files and permission.
