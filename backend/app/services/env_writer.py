import os
import re
from pathlib import Path

PROJECT_ROOT = Path(__file__).parent.parent.parent.parent
ENV_PATH = PROJECT_ROOT / ".env"


def upsert_keys(updates: dict[str, str]) -> None:
    """Atomically upsert KEY=VALUE pairs in .env, preserving comments and blank lines."""
    text = ENV_PATH.read_text(encoding="utf-8") if ENV_PATH.exists() else ""
    lines = text.splitlines(keepends=True)

    updated: set[str] = set()
    new_lines: list[str] = []

    for line in lines:
        m = re.match(r"^([A-Z0-9_]+)\s*=", line)
        if m and m.group(1) in updates:
            key = m.group(1)
            new_lines.append(f"{key}={updates[key]}\n")
            updated.add(key)
        else:
            new_lines.append(line)

    for key, value in updates.items():
        if key not in updated:
            new_lines.append(f"{key}={value}\n")

    tmp = ENV_PATH.with_suffix(".env.tmp")
    tmp.write_text("".join(new_lines), encoding="utf-8")
    os.replace(tmp, ENV_PATH)


def read_key(key: str) -> str:
    if not ENV_PATH.exists():
        return ""
    for line in ENV_PATH.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^([A-Z0-9_]+)\s*=\s*(.*)", line)
        if m and m.group(1) == key:
            return m.group(2).strip().strip('"').strip("'")
    return ""
