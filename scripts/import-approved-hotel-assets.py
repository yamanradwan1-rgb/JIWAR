#!/usr/bin/env python3
"""Import only explicitly approved, owner-supplied local hospitality photos.

Dry-run is the default. No network access or retrieval is implemented.
See docs/reviews/phase01-4-premium/hilton-final/IMPORT.md.
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import re
import stat
import sys
import tempfile
import warnings
from datetime import date
from pathlib import Path

from PIL import Image, ImageCms, ImageOps, features


SLOTS = (
    "hero", "arrival", "guest-home", "accommodation", "dining-bacchus",
    "dining-spectrum", "beach-bar", "spa", "beach", "pool", "family",
    "events", "hotel-services",
)
WIDTHS = (640, 1280, 1920)
FORMATS = {"JPEG", "PNG", "WEBP"}
MIN_WIDTH, MIN_HEIGHT = 1920, 960
MAX_PIXELS = 48_000_000
MAX_FILE_BYTES = 40 * 1024 * 1024
SCOPES = ("jiwar-private-presentation", "jiwar-public-web")
SHA256 = re.compile(r"^[0-9a-f]{64}$")
POSITION = re.compile(r"^(?:100|[0-9]{1,2})(?:\.[0-9]+)?% (?:100|[0-9]{1,2})(?:\.[0-9]+)?%$")
ROOT = Path(__file__).resolve().parents[1]
PUBLIC_DIR = ROOT / "public" / "images" / "hilton-approved"
MANIFEST = ROOT / "src" / "lib" / "hotel-photos.generated.json"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def local_path(path: Path) -> Path:
    """Do not accept URL/UNC/device paths or Windows network-mapped drives."""
    def check(candidate: Path) -> None:
        raw = str(candidate)
        require("://" not in raw and not raw.startswith(("\\\\", "//")),
                "Network, URL and device paths are not accepted.")
        if os.name == "nt":
            import ctypes
            # DRIVE_REMOTE == 4; DRIVE_UNKNOWN/NO_ROOT_DIR == 0/1.
            if candidate.is_absolute():
                kind = ctypes.windll.kernel32.GetDriveTypeW(str(candidate.anchor))
                require(kind not in (0, 1, 4), "Source must be on a local drive.")
    check(path)
    absolute = Path(os.path.abspath(path))
    check(absolute)
    for part in (*reversed(absolute.parents), absolute):
        metadata = part.lstat()
        reparse = getattr(metadata, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
        require(not stat.S_ISLNK(metadata.st_mode) and not reparse,
                "Source paths cannot traverse symbolic links, junctions or other reparse points.")
    resolved = absolute.resolve(strict=True)
    check(resolved)
    return resolved


def contained_file(folder: Path, name: str) -> Path:
    require(isinstance(name, str) and bool(name.strip()), "A local relative filename is required.")
    require("://" not in name and ":" not in name and not name.startswith(("\\", "/")),
            "Use a relative filename inside the owner-supplied directory.")
    relative = Path(name)
    require(not relative.is_absolute() and ".." not in relative.parts,
            "Absolute paths and parent traversal are not accepted.")
    result = local_path(folder / relative)
    require(result.is_relative_to(folder) and result.is_file(),
            "File must resolve inside the owner-supplied directory.")
    require(not result.is_relative_to(ROOT / "public"),
            "Use private intake files outside the project's public directory.")
    return result


def text_field(value: object, label: str, max_length: int = 300) -> str:
    require(isinstance(value, str), f"{label} must be text.")
    assert isinstance(value, str)
    value = value.strip()
    require(0 < len(value) <= max_length and all(ord(c) >= 32 and ord(c) != 127 for c in value),
            f"{label} must contain 1-{max_length} printable characters.")
    return value


def position_field(value: object, label: str) -> str:
    value = text_field(value, label, 32)
    require(POSITION.fullmatch(value) is not None and
            all(0 <= float(part[:-1]) <= 100 for part in value.split()),
            f"{label} must be two percentages between 0% and 100%, e.g. 50% 45%.")
    return value


def check_approval(value: object) -> dict:
    require(isinstance(value, dict), "An explicit human approval object is required.")
    assert isinstance(value, dict)
    require(value.get("status") == "approved", "Approval status must be 'approved'.")
    require(value.get("scope") in SCOPES, f"Approval must explicitly cover one of {SCOPES}.")
    approved_at = text_field(value.get("approvedAt"), "approval.approvedAt", 10)
    require(re.fullmatch(r"\d{4}-\d{2}-\d{2}", approved_at) is not None,
            "approval.approvedAt must be an ISO date (YYYY-MM-DD).")
    date.fromisoformat(approved_at)
    return {
        "status": "approved",
        "scope": value["scope"],
        "approvedBy": text_field(value.get("approvedBy"), "approval.approvedBy"),
        "reference": text_field(value.get("reference"), "approval.reference"),
        "approvedAt": approved_at,
    }


def read_photo(path: Path, source_hash: str) -> tuple[Image.Image, str]:
    require(0 < path.stat().st_size <= MAX_FILE_BYTES, "Source file must be at most 40 MiB.")
    with path.open("rb") as stream:
        data = stream.read(MAX_FILE_BYTES + 1)
    require(0 < len(data) <= MAX_FILE_BYTES, "Source file must be at most 40 MiB.")
    require(digest(data) == source_hash, "Source SHA-256 differs from the approved file.")

    # Validate the actual decoded format, not merely the supplied filename.
    with warnings.catch_warnings():
        warnings.simplefilter("error", Image.DecompressionBombWarning)
        with Image.open(io.BytesIO(data)) as probe:
            source_format = probe.format
            require(source_format in FORMATS, "Only actual JPEG, PNG and WebP photos are accepted.")
            require(probe.width * probe.height <= MAX_PIXELS, "Source exceeds the 48-megapixel limit.")
            require(getattr(probe, "n_frames", 1) == 1, "Animated or multipage images are not accepted.")
            probe.verify()
        with Image.open(io.BytesIO(data)) as original:
            original.load()
            oriented = ImageOps.exif_transpose(original)
            require(oriented.width >= MIN_WIDTH and oriented.height >= MIN_HEIGHT,
                    f"Source must be at least {MIN_WIDTH} x {MIN_HEIGHT} pixels after orientation.")
            if "A" in oriented.getbands() or "transparency" in oriented.info:
                require(oriented.convert("RGBA").getchannel("A").getextrema() == (255, 255),
                        "Transparent or cutout imagery is not accepted as a hotel photo.")
            icc = oriented.info.get("icc_profile")
            if icc:
                # Convert tagged originals to sRGB before stripping their metadata.
                source_profile = ImageCms.ImageCmsProfile(io.BytesIO(icc))
                srgb = ImageCms.createProfile("sRGB")
                mode = oriented.mode if oriented.mode in ("RGB", "CMYK", "L", "LAB") else "RGB"
                converted = ImageCms.profileToProfile(oriented.convert(mode), source_profile, srgb,
                                                      outputMode="RGB")
            else:
                require(oriented.mode != "CMYK", "Untagged CMYK images require a color-managed RGB export.")
                converted = oriented.convert("RGB")
            # Construct a clean RGB image so no EXIF/GPS/ICC/XMP metadata is inherited.
            clean = Image.new("RGB", converted.size)
            clean.paste(converted)
    assert source_format in FORMATS
    return clean, source_format


def encode_variant(image: Image.Image, slot: str, width: int) -> tuple[dict, bytes]:
    height = max(1, round(image.height * width / image.width))
    resized = image.resize((width, height), Image.Resampling.LANCZOS)
    buffer = io.BytesIO()
    resized.save(buffer, format="WEBP", quality=86, method=6)
    data = buffer.getvalue()
    with Image.open(io.BytesIO(data)) as check:
        check.load()
        require(check.format == "WEBP" and check.size == (width, height),
                "Encoded WebP failed its format or dimension verification.")
    sha = digest(data)
    src = f"/images/hilton-approved/{slot}-{width}-{sha}.webp"
    return {"src": src, "width": width, "height": height, "sha256": sha, "bytes": len(data)}, data


def prepare_photo(entry: object, folder: Path) -> tuple[str, dict, dict[str, bytes]]:
    require(isinstance(entry, dict), "Each approval entry must be an object.")
    assert isinstance(entry, dict)
    slot = entry.get("slot")
    require(slot in SLOTS, f"Unknown photo slot: {slot!r}.")
    assert isinstance(slot, str)
    approval = check_approval(entry.get("approval"))
    source_hash = text_field(entry.get("sourceSha256"), "sourceSha256", 64).lower()
    require(SHA256.fullmatch(source_hash) is not None, "sourceSha256 must be a 64-digit SHA-256 hash.")
    alt = entry.get("alt")
    require(isinstance(alt, dict), "Localized alt text is required.")
    assert isinstance(alt, dict)
    record = {
        "alt": {lang: text_field(alt.get(lang), f"alt.{lang}") for lang in ("en", "ar")},
        "position": position_field(entry.get("position"), "position"),
        "positionMobile": position_field(entry.get("positionMobile"), "positionMobile"),
    }
    if "credit" in entry:
        record["credit"] = text_field(entry["credit"], "credit")
    path = contained_file(folder, entry.get("file"))
    image, source_format = read_photo(path, source_hash)
    try:
        variants = []
        outputs = {}
        for width in WIDTHS:
            variant, data = encode_variant(image, slot, width)
            variants.append(variant)
            outputs[Path(variant["src"]).name] = data
        record["variants"] = variants
        record["audit"] = {
            "importerVersion": 1,
            "sourceSha256": source_hash,
            "sourceFormat": source_format,
            "sourceWidth": image.width,
            "sourceHeight": image.height,
            "approval": approval,
        }
    finally:
        image.close()
    return slot, record, outputs


def read_manifest() -> tuple[bytes, dict]:
    require(MANIFEST.resolve(strict=True) == MANIFEST, "Manifest path must not be redirected.")
    require(PUBLIC_DIR.resolve() == PUBLIC_DIR, "Approved output path must not be redirected.")
    raw = MANIFEST.read_bytes()
    manifest = json.loads(raw)
    require(isinstance(manifest, dict), "Generated manifest must be an object keyed by slot.")
    for slot, record in manifest.items():
        require(slot in SLOTS and isinstance(record, dict), "Invalid existing manifest entry.")
        require(isinstance(record.get("audit"), dict), f"{slot}: missing approval audit.")
        audit = record["audit"]
        check_approval(audit.get("approval"))
        require(SHA256.fullmatch(str(audit.get("sourceSha256", ""))) is not None,
                f"{slot}: invalid existing source hash.")
        variants = record.get("variants")
        require(isinstance(variants, list) and len(variants) == len(WIDTHS),
                f"{slot}: invalid existing variants.")
        for width, variant in zip(WIDTHS, variants):
            sha = variant.get("sha256")
            require(isinstance(sha, str) and SHA256.fullmatch(sha) is not None,
                    f"{slot}: invalid existing variant hash.")
            name = f"{slot}-{width}-{sha}.webp"
            require(variant.get("width") == width and variant.get("src") == f"/images/hilton-approved/{name}",
                    f"{slot}: invalid existing variant path.")
            path = PUBLIC_DIR / name
            require(path.is_file() and path.resolve() == path and digest(path.read_bytes()) == sha,
                    f"{slot}: an existing approved derivative is missing, redirected or altered.")
    return raw, manifest


def apply_import(raw_manifest: bytes, manifest: dict, outputs: dict[str, bytes]) -> None:
    """Publish validated immutable derivatives, then atomically replace the manifest."""
    require(MANIFEST.read_bytes() == raw_manifest, "Manifest changed; rerun with the latest inputs.")
    require(PUBLIC_DIR.resolve() == PUBLIC_DIR, "Approved output path must not be redirected.")
    PUBLIC_DIR.mkdir(parents=True, exist_ok=True)
    created = []
    temp_manifest = None
    try:
        for name, data in outputs.items():
            target = PUBLIC_DIR / name
            require(target.resolve() == target, "Approved output file must not be redirected.")
            if target.exists():
                require(target.is_file() and digest(target.read_bytes()) == digest(data),
                        f"Existing derivative differs: {name}.")
                continue
            with target.open("xb") as stream:
                created.append(target)
                stream.write(data)
        require(MANIFEST.read_bytes() == raw_manifest, "Manifest changed; rerun with the latest inputs.")
        content = json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"
        with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", newline="\n",
                                         dir=MANIFEST.parent, prefix=".hotel-photos-",
                                         suffix=".tmp", delete=False) as stream:
            temp_manifest = Path(stream.name)
            stream.write(content)
        os.replace(temp_manifest, MANIFEST)
    except BaseException:
        for path in created:
            path.unlink(missing_ok=True)
        raise
    finally:
        if temp_manifest is not None:
            temp_manifest.unlink(missing_ok=True)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", required=True, type=Path,
                        help="Owner-supplied local directory containing original images and approval JSON.")
    parser.add_argument("--approvals", default="approvals.json",
                        help="Relative filename inside the source directory (default: approvals.json).")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--dry-run", action="store_true", help="Validate and encode in memory only (default).")
    mode.add_argument("--apply", action="store_true", help="Write approved derivatives and manifest.")
    parser.add_argument("--replace", action="store_true", help="Allow replacing an existing slot mapping.")
    args = parser.parse_args()
    try:
        require(features.check("webp"), "Pillow with WebP support is required.")
        folder = local_path(args.source_dir)
        require(folder.is_dir() and not folder.is_relative_to(ROOT / "public"),
                "Source directory must be a local directory outside public.")
        approvals = json.loads(contained_file(folder, args.approvals).read_text(encoding="utf-8-sig"))
        require(isinstance(approvals, dict) and isinstance(approvals.get("photos"), list),
                "Approval JSON must contain a photos array.")
        entries = approvals["photos"]
        require(0 < len(entries) <= len(SLOTS), "Supply at least one and at most one entry per supported slot.")
        raw_manifest, manifest = read_manifest()
        prepared = {}
        outputs = {}
        for entry in entries:
            slot, record, derivatives = prepare_photo(entry, folder)
            require(slot not in prepared, f"Duplicate approval for slot {slot}.")
            require(slot not in manifest or manifest[slot] == record or args.replace,
                    f"{slot} already has an approved photo; use --replace to change its mapping.")
            prepared[slot] = record
            outputs.update(derivatives)
        merged = {slot: prepared.get(slot, manifest.get(slot))
                  for slot in SLOTS if slot in prepared or slot in manifest}
        # Every input has passed the approval, decoding and output checks before any write.
        if args.apply:
            apply_import(raw_manifest, merged, outputs)
        print(json.dumps({"mode": "applied" if args.apply else "dry-run",
                          "written": bool(args.apply),
                          "validatedSlots": list(prepared),
                          "photos": prepared}, ensure_ascii=True, indent=2))
        return 0
    except (OSError, ValueError, TypeError, AttributeError, KeyError, SyntaxError,
            Image.DecompressionBombError, Image.DecompressionBombWarning, ImageCms.PyCMSError) as exc:
        print(f"Import rejected: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
