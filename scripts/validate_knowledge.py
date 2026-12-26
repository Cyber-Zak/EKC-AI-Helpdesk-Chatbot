"""Validate processed Markdown knowledge files for required metadata and unexpected PII/contacts.

Usage:
    python scripts/validate_knowledge.py [directory]

Defaults to `knowledge/processed/`. Exits 0 if all files pass, 1 if any issue is found.
"""

from __future__ import annotations

import datetime as dt
import re
import sys
from pathlib import Path

# Officially published EKCTC office contacts approved for Phase 1 processed files.
ALLOWED_PHONES_DIGITS = {
    "919744500040",
    "9744500040",
    "919446009824",
    "9446009824",
    "918086331155",
    "8086331155",
    "04833013666",
    "04833013301",
    "3013666",
    "3013301",
}

ALLOWED_EMAILS = {
    "office@ekc.edu.in",
    "gm@ekc.edu.in",
}

REQUIRED_FIELDS = ("title", "source_file", "source_date", "verified")

BLOCKED_DOMAINS = (
    "zollege.in",
)

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}\b")
# Matches international (+91...), STD landlines (0483-...), or 10-digit Indian mobile numbers.
PHONE_RE = re.compile(
    r"(?<!\d)(?:\+?\d{1,3}[\s\-]?)?(?:\(\d{2,5}\)|\d{2,5})?[\s\-]?\d{3,5}[\s\-]?\d{2}[\s\-]?\d{2}[\s\-]?\d{2}(?!\d)"
    r"|(?<!\d)0\d{2,4}[\s\-]?\d{6,8}(?!\d)"
    r"|(?<!\d)[6-9]\d{9}(?!\d)"
)
# Matches Aadhaar-style 12-digit IDs (plain or 4-4-4 grouped) and PAN-style IDs.
AADHAAR_RE = re.compile(r"(?<!\d)\d{4}[\s\-]\d{4}[\s\-]\d{4}(?!\d)|(?<!\d)\d{12}(?!\d)")
PAN_RE = re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b")
LONG_ID_RE = re.compile(r"(?<!\d)\d{9,}(?!\d)")


def parse_frontmatter(text: str) -> tuple[dict[str, str] | None, str]:
    """Parse minimal YAML frontmatter delimited by `---` lines."""
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return None, text
    end_idx = None
    for i in range(1, len(lines)):
        if lines[i].strip() == "---":
            end_idx = i
            break
    if end_idx is None:
        return None, text

    meta: dict[str, str] = {}
    for raw in lines[1:end_idx]:
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if ":" not in line:
            return None, "\n".join(lines[end_idx + 1 :])
        key, val = line.split(":", 1)
        val = val.strip()
        if len(val) >= 2 and val[0] == val[-1] and val[0] in ('"', "'"):
            val = val[1:-1]
        meta[key.strip()] = val
    body = "\n".join(lines[end_idx + 1 :]).strip()
    return meta, body


def _digits_only(value: str) -> str:
    return re.sub(r"\D", "", value)


def validate_content(path_label: str, text: str) -> list[str]:
    errors: list[str] = []
    meta, body = parse_frontmatter(text)
    if meta is None:
        return [f"{path_label}: missing or malformed YAML frontmatter"]

    for field in REQUIRED_FIELDS:
        if field not in meta or meta[field] == "":
            errors.append(f"{path_label}: missing required frontmatter field '{field}'")

    if "source_date" in meta and meta["source_date"]:
        try:
            dt.date.fromisoformat(meta["source_date"])
        except ValueError:
            errors.append(f"{path_label}: invalid ISO source_date '{meta['source_date']}'")

    if "verified" in meta and meta["verified"] not in ("true", "false"):
        errors.append(
            f"{path_label}: frontmatter 'verified' must be boolean true or false (got '{meta['verified']}')"
        )

    if not body:
        errors.append(f"{path_label}: markdown body is empty")

    for domain in BLOCKED_DOMAINS:
        if domain in text.lower():
            errors.append(f"{path_label}: contains blocked third-party/PII domain '{domain}'")

    for match in EMAIL_RE.findall(text):
        if match.lower() not in ALLOWED_EMAILS:
            errors.append(f"{path_label}: unexpected email address '{match}'")

    # Check phones first and record digit spans that matched an approved phone.
    for match in PHONE_RE.finditer(text):
        raw = match.group(0).strip()
        digits = _digits_only(raw)
        if not digits:
            continue
        # Ignore pure dates like 2026-12-26 or short numeric sequences < 7 digits.
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw) or len(digits) < 7:
            continue
        if digits not in ALLOWED_PHONES_DIGITS:
            errors.append(f"{path_label}: unexpected phone/number '{raw}'")

    for match in AADHAAR_RE.findall(text):
        digits = _digits_only(match)
        if digits not in ALLOWED_PHONES_DIGITS:
            errors.append(f"{path_label}: potential ID number (Aadhaar-like) '{match}'")

    for match in PAN_RE.findall(text):
        errors.append(f"{path_label}: potential ID number (PAN-like) '{match}'")

    for match in LONG_ID_RE.findall(text):
        if match not in ALLOWED_PHONES_DIGITS:
            errors.append(f"{path_label}: unexpected long numeric ID '{match}'")

    return errors


def validate_directory(directory: Path) -> tuple[int, list[str]]:
    if not directory.is_dir():
        return 0, [f"Directory not found: {directory}"]
    files = sorted(directory.glob("*.md"))
    if not files:
        return 0, [f"No markdown files found in {directory}"]
    all_errors: list[str] = []
    for path in files:
        content = path.read_text(encoding="utf-8")
        all_errors.extend(validate_content(str(path), content))
    return len(files), all_errors


def main(argv: list[str]) -> int:
    target = Path(argv[1]) if len(argv) > 1 else Path("knowledge/processed")
    count, errors = validate_directory(target)
    if errors:
        print(f"FAILED ({count} files checked, {len(errors)} issue(s)):")
        for err in errors:
            print(f"  - {err}")
        return 1
    print(f"PASSED: {count} processed markdown files verified with valid metadata and no unexpected PII/contacts.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
