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


def build_webos_ipk() -> Path:
    out_path = RELEASES_DIR / f"{APP_ID}_{VERSION}_all.ipk"
    webos_dir = DIST_DIR / "webos"

    debian_binary = b"2.0\n"

    # Build control.tar.gz
    control_content = (
        f"Package: {APP_ID}\n"
        f"Version: {VERSION}\n"
        f"Section: misc\n"
        f"Priority: optional\n"
        f"Architecture: all\n"
        f"Maintainer: Cozy Voxel Studio <support@cozyvoxel.tv>\n"
        f"Description: Relaxing 100% original cozy voxel ambient worlds for Smart TV.\n"
    ).encode("utf-8")

    control_buf = io.BytesIO()
    with tarfile.open(fileobj=control_buf, mode="w:gz") as tar:
        info = tarfile.TarInfo(name="./control")
        info.size = len(control_content)
        info.mtime = BUILD_TIME
        info.mode = 0o644
        tar.addfile(info, io.BytesIO(control_content))
    control_tgz = control_buf.getvalue()

    # Build data.tar.gz containing ./usr/palm/applications/com.cozyvoxel.worlds/...
    data_buf = io.BytesIO()
    app_prefix = f"./usr/palm/applications/{APP_ID}"
    with tarfile.open(fileobj=data_buf, mode="w:gz") as tar:
        for item in sorted(webos_dir.rglob("*")):
            if item.is_file():
                rel = item.relative_to(webos_dir).as_posix()
                data = item.read_bytes()
                info = tarfile.TarInfo(name=f"{app_prefix}/{rel}")
                info.size = len(data)
                info.mtime = BUILD_TIME
                info.mode = 0o644
                tar.addfile(info, io.BytesIO(data))
    data_tgz = data_buf.getvalue()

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
