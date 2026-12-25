import argparse
import shutil
import sys
import time
import zipfile
from pathlib import Path

SCRIPT_DIR = Path(__file__).resolve().parent
PUBLISH_DIR = SCRIPT_DIR / "bin" / "Publish"
LATEST_ARCHIVE_NAME = "BG3ModManager_Latest.zip"
DEFAULT_CLEAN_PATHS = (
    PUBLISH_DIR / "Data",
    PUBLISH_DIR / "Orders",
    PUBLISH_DIR / "_Logs",
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Create BG3 Mod Manager release archives from bin/Publish."
    )
    parser.add_argument(
        "version",
        help="Release version used in the versioned zip name, for example 1.0.0.",
    )
    parser.add_argument(
        "--publish-dir",
        default=str(PUBLISH_DIR),
        help="Directory to package. Defaults to bin/Publish next to this script.",
    )
    parser.add_argument(
        "--latest-name",
        default=LATEST_ARCHIVE_NAME,
        help="File name for the copied latest archive.",
    )
    parser.add_argument(
        "--skip-wait",
        action="store_true",
        help="Skip the startup delay that gives the publish step time to finish copying files.",
    )
    parser.add_argument(
        "--wait-seconds",
        type=float,
        default=3.0,
        help="Seconds to wait before packaging when --skip-wait is not used.",
    )
    return parser.parse_args()


def remove_path(path: Path) -> None:
    if not path.exists():
        return

    if path.is_dir():
        shutil.rmtree(path, ignore_errors=True)
    else:
        path.unlink()

    print(f"Removed {path}")


def clean_publish_directory(publish_dir: Path) -> None:
    for path in DEFAULT_CLEAN_PATHS:
        if path.parent == PUBLISH_DIR:
            remove_path(publish_dir / path.relative_to(PUBLISH_DIR))


def create_release_archive(source_dir: Path, archive_path: Path) -> None:
    with zipfile.ZipFile(archive_path, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for file_path in sorted(source_dir.rglob("*")):
            if file_path.is_dir():
                continue
            archive.write(file_path, arcname=file_path.relative_to(source_dir))


def main() -> int:
    args = parse_args()
    publish_dir = Path(args.publish_dir).resolve()

    if not publish_dir.is_dir():
        print(f"Publish directory does not exist: {publish_dir}", file=sys.stderr)
        return 1

    versioned_archive = SCRIPT_DIR / f"BG3ModManager_v{args.version}.zip"
    latest_archive = SCRIPT_DIR / args.latest_name

    if not args.skip_wait and args.wait_seconds > 0:
        time.sleep(args.wait_seconds)

    clean_publish_directory(publish_dir)
    remove_path(versioned_archive)
    remove_path(latest_archive)

    print(f"Writing release zip: {versioned_archive.name}")
    create_release_archive(publish_dir, versioned_archive)
    shutil.copy2(versioned_archive, latest_archive)
    print(f"Copied latest archive: {latest_archive.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
