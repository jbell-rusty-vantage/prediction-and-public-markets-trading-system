"""Validate the dependency-free structural rules of the vault (an OKF v0.1 bundle).

Checks: YAML frontmatter with a non-empty `type` on every note except index.md and log.md;
internal links are relative (no leading `/`), stay inside the vault, and point at files that exist.
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path


RESERVED_NAMES = {"index.md", "log.md"}
LINK_PATTERN = re.compile(r"(?<!!)\[[^]]+\]\(([^)#\s]+\.(?:md|pdf|png|jpg|jpeg|svg|base|canvas))(?:#[^)]*)?\)")
TYPE_PATTERN = re.compile(r"(?m)^type:\s*(.+?)\s*$")


def validate_concept(path: Path, bundle: Path) -> list[str]:
    text = path.read_text(encoding="utf-8")
    errors: list[str] = []

    if not text.startswith("---\n") and not text.startswith("---\r\n"):
        errors.append("missing opening YAML frontmatter delimiter")
        return errors

    normalized = text.replace("\r\n", "\n")
    closing = normalized.find("\n---\n", 4)
    if closing == -1:
        errors.append("missing closing YAML frontmatter delimiter")
        return errors

    frontmatter = normalized[4:closing]
    type_match = TYPE_PATTERN.search(frontmatter)
    if not type_match or not type_match.group(1).strip(" '\""):
        errors.append("frontmatter must contain a non-empty type field")

    errors.extend(validate_links(normalized, path, bundle))
    return errors


def validate_links(text: str, source: Path, bundle: Path) -> list[str]:
    errors: list[str] = []
    for target in LINK_PATTERN.findall(text):
        if "://" in target:
            continue
        if target.startswith("/"):
            errors.append(f"link starts with '/', use a path relative to the note: {target}")
            continue
        destination = source.parent / target
        if not destination.resolve().is_relative_to(bundle.resolve()):
            errors.append(f"internal link escapes bundle: {target}")
        elif not destination.is_file():
            errors.append(f"broken internal link: {target}")
    return errors


def validate_bundle(bundle: Path) -> list[str]:
    errors: list[str] = []
    for path in sorted(bundle.rglob("*.md")):
        relative = path.relative_to(bundle)
        if path.name in RESERVED_NAMES:
            text = path.read_text(encoding="utf-8")
            errors.extend(f"{relative}: {error}" for error in validate_links(text, path, bundle))
            continue
        errors.extend(f"{relative}: {error}" for error in validate_concept(path, bundle))
    return errors


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bundle", type=Path, help="Path to the OKF bundle root")
    args = parser.parse_args()
    bundle = args.bundle.resolve()

    if not bundle.is_dir():
        parser.error(f"bundle directory does not exist: {bundle}")

    errors = validate_bundle(bundle)
    if errors:
        print("OKF validation failed:", file=sys.stderr)
        for error in errors:
            print(f"- {error}", file=sys.stderr)
        return 1

    count = sum(1 for path in bundle.rglob("*.md") if path.name not in RESERVED_NAMES)
    print(f"OKF structure valid: {count} concept document(s) in {bundle}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

