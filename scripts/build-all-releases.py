#!/usr/bin/env python3
"""
Cozy Voxel Worlds TV v1.0.0 — Pure-Python Release Packager (stdlib only)
Builds store-ready platform bundles in releases/ and generates SHA256SUMS.txt.
"""

from __future__ import annotations

import hashlib
import io
import os
import tarfile
import time
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RELEASES_DIR = ROOT / "releases"
DIST_DIR = ROOT / "dist"
PLATFORMS_DIR = ROOT / "platforms"
STORE_KIT_DIR = RELEASES_DIR / "store-kit"

APP_ID = "com.cozyvoxel.worlds"
VERSION = "1.0.0"
BUILD_TIME = int(time.time())


def add_dir_to_zip(
    zf: zipfile.ZipFile,
    src_dir: Path,
    prefix: str = "",
    exclude_dirs: set[str] | None = None,
) -> int:
    count = 0
    if not src_dir.exists():
        return 0
    skip_dirs = exclude_dirs or set()
    for item in sorted(src_dir.rglob("*")):
        if not item.is_file():
            continue
        rel_parts = item.relative_to(src_dir).parts
        if skip_dirs and any(part in skip_dirs for part in rel_parts[:-1]):
            continue
        rel = item.relative_to(src_dir).as_posix()
        arcname = f"{prefix}{rel}" if prefix else rel
        zf.write(item, arcname)
        count += 1
    return count


def build_zip(
    out_path: Path,
    src_dir: Path,
    prefix: str = "",
    exclude_dirs: set[str] | None = None,
) -> None:
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        add_dir_to_zip(zf, src_dir, prefix=prefix, exclude_dirs=exclude_dirs)


def build_tizen_wgt() -> Path:
    out_path = RELEASES_DIR / f"CozyVoxelWorlds-{VERSION}.wgt"
    build_zip(out_path, DIST_DIR / "tizen")
    return out_path


def _ar_entry(name: str, data: bytes, mtime: int = BUILD_TIME) -> bytes:
    header = (
        f"{name:<16}"
        f"{mtime:<12}"
        f"{0:<6}"
        f"{0:<6}"
        f"{'100644':<8}"
        f"{len(data):<10}"
        f"`\n"
    ).encode("ascii")
    payload = data + (b"\n" if len(data) % 2 == 1 else b"")
    return header + payload


def _make_tar_gz(entries: list[tuple[str, bytes | None, int]]) -> bytes:
    """Create a GNU-format gzipped tar archive matching official ares-package v2."""
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz", format=tarfile.GNU_FORMAT) as tar:
        for arcname, data, mode in entries:
            info = tarfile.TarInfo(name=arcname)
            info.mtime = BUILD_TIME
            info.mode = mode
            info.uid = 0
            info.gid = 0
            info.uname = "root"
            info.gname = "root"
            if data is None:
                info.type = tarfile.DIRTYPE
                info.size = 0
                tar.addfile(info)
            else:
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
    return buf.getvalue()


def build_webos_ipk() -> Path:
    import json

    out_path = RELEASES_DIR / f"{APP_ID}_{VERSION}_all.ipk"
    webos_dir = DIST_DIR / "webos"

    debian_binary = b"2.0\n"

    app_files: dict[str, bytes] = {}
    for item in sorted(webos_dir.rglob("*")):
        if item.is_file():
            rel = item.relative_to(webos_dir).as_posix()
            app_files[rel] = item.read_bytes()

    pkginfo_bytes = (
        json.dumps({"id": APP_ID, "version": VERSION, "app": APP_ID}, indent=2) + "\n"
    ).encode("utf-8")

    installed_size = sum(len(v) for v in app_files.values()) + len(pkginfo_bytes)

    # Build control.tar.gz (no leading ./)
    control_content = (
        f"Package: {APP_ID}\n"
        f"Version: {VERSION}\n"
        f"Section: misc\n"
        f"Priority: optional\n"
        f"Architecture: all\n"
        f"Installed-Size: {installed_size}\n"
        f"Maintainer: N/A <nobody@example.com>\n"
        f"Description: This is a webOS application.\n"
        f"webOS-Package-Format-Version: 2\n"
        f"webOS-Packager-Version: x.y.x\n"
    ).encode("utf-8")

    control_tgz = _make_tar_gz([("control", control_content, 0o644)])

    # Build data.tar.gz containing usr/palm/applications/... and usr/palm/packages/... (no leading ./)
    app_base = f"usr/palm/applications/{APP_ID}"
    pkg_base = f"usr/palm/packages/{APP_ID}"
    nested_dirs: set[str] = set()
    for rel in app_files.keys():
        parts = rel.split("/")[:-1]
        cur = app_base
        for part in parts:
            cur = f"{cur}/{part}"
            nested_dirs.add(cur)

    data_entries: list[tuple[str, bytes | None, int]] = [
        ("usr", None, 0o755),
        ("usr/palm", None, 0o755),
        ("usr/palm/applications", None, 0o755),
        (app_base, None, 0o755),
    ]
    for d in sorted(nested_dirs):
        data_entries.append((d, None, 0o755))
    data_entries.extend([
        ("usr/palm/packages", None, 0o755),
        (pkg_base, None, 0o755),
    ])
    for rel in sorted(app_files.keys()):
        data_entries.append((f"{app_base}/{rel}", app_files[rel], 0o644))
    data_entries.append((f"{pkg_base}/packageinfo.json", pkginfo_bytes, 0o644))

    data_tgz = _make_tar_gz(data_entries)

    # Write valid Debian ar archive
    with out_path.open("wb") as f:
        f.write(b"!<arch>\n")
        f.write(_ar_entry("debian-binary", debian_binary))
        f.write(_ar_entry("control.tar.gz", control_tgz))
        f.write(_ar_entry("data.tar.gz", data_tgz))

    return out_path


def build_roku_zip(out_name: str, is_screensaver: bool = False) -> Path:
    out_path = RELEASES_DIR / out_name
    roku_dir = PLATFORMS_DIR / "roku"

    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        manifest_text = (roku_dir / "manifest").read_text(encoding="utf-8")
        if is_screensaver:
            manifest_text = manifest_text.replace(
                "title=Cozy Voxel Worlds TV",
                "title=Cozy Voxel Worlds Screensaver",
            )
        zf.writestr("manifest", manifest_text)
        for sub in ("source", "components", "images"):
            sub_dir = roku_dir / sub
            if sub_dir.exists():
                add_dir_to_zip(zf, sub_dir, prefix=f"{sub}/")
    return out_path


def build_project_zip(
    out_name: str,
    src_dir: Path,
    exclude_dirs: set[str] | None = None,
) -> Path:
    out_path = RELEASES_DIR / out_name
    build_zip(out_path, src_dir, exclude_dirs=exclude_dirs)
    return out_path


def write_sha256sums(files: list[Path]) -> Path:
    sums_path = RELEASES_DIR / "SHA256SUMS.txt"
    lines: list[str] = []
    for path in sorted(files, key=lambda p: p.name):
        h = hashlib.sha256()
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
        lines.append(f"{h.hexdigest()}  {path.name}")
    sums_path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return sums_path


def main() -> None:
    RELEASES_DIR.mkdir(parents=True, exist_ok=True)
    artifacts: list[Path] = [
        build_tizen_wgt(),
        build_webos_ipk(),
        build_roku_zip(f"cozy-voxel-worlds-roku-channel-v{VERSION}.zip", is_screensaver=False),
        build_roku_zip(f"cozy-voxel-worlds-roku-screensaver-v{VERSION}.zip", is_screensaver=True),
        build_project_zip(
            f"cozy-voxel-worlds-android-tv-project-v{VERSION}.zip",
            PLATFORMS_DIR / "android-tv",
            exclude_dirs={"build", ".gradle"},
        ),
        build_project_zip(f"cozy-voxel-worlds-web-pwa-v{VERSION}.zip", DIST_DIR / "web-pwa"),
        build_project_zip(f"cozy-voxel-worlds-store-kit-v{VERSION}.zip", STORE_KIT_DIR),
    ]
    # Include any pre-built APK / AAB installers already in releases/
    for extra in sorted(RELEASES_DIR.iterdir()):
        if extra.is_file() and extra.suffix.lower() in {".apk", ".aab"}:
            artifacts.append(extra)
    sums_path = write_sha256sums(artifacts)
    print(f"Built {len(artifacts)} release artifacts in {RELEASES_DIR}:")
    for a in artifacts:
        print(f"  - {a.name} ({a.stat().st_size:,} bytes)")
    print(f"Checksums written to {sums_path.name}")


if __name__ == "__main__":
    main()
