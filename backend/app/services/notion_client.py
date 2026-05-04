import asyncio
import re
import time
from datetime import datetime, timezone
from typing import Any

from sqlmodel import Session
from notion_client import AsyncClient

from app.models import Setting


def extract_page_id(value: str) -> str:
    """Accept a bare ID, a dashed UUID, or a full Notion URL and return a bare 32-char hex ID."""
    segment = value.rstrip("/").split("/")[-1]  # last path component
    # Bare 32-char hex or UUID with dashes (e.g. "35664c15-16de-803b-...")
    bare = re.sub(r"-", "", segment)
    if re.fullmatch(r"[0-9a-fA-F]{32}", bare):
        return bare.lower()
    # Notion URL slug: "Page-Title-{32hexchars}"
    m = re.search(r"-([0-9a-f]{32})$", segment.lower())
    if m:
        return m.group(1)
    return value  # pass through; Notion API will reject if invalid


_DB_NAMES: dict[str, str] = {
    "ideas": "Clarity Thinker — Ideas",
    "scripts": "Clarity Thinker — Approved Scripts",
    "repurpose": "Clarity Thinker — Repurposing",
}

_SETTING_KEYS: dict[str, str] = {
    "ideas": "notion_ideas_db_id",
    "scripts": "notion_scripts_db_id",
    "repurpose": "notion_repurpose_db_id",
}

# Property schemas for each DB (Title property is added automatically)
_DB_SCHEMAS: dict[str, dict[str, Any]] = {
    "ideas": {
        "Pillar": {"select": {}},
        "Status": {
            "select": {
                "options": [
                    {"name": "draft", "color": "gray"},
                    {"name": "approved", "color": "green"},
                    {"name": "rejected", "color": "red"},
                    {"name": "edited", "color": "blue"},
                ]
            }
        },
        "Hooks": {"rich_text": {}},
        "Angle": {"rich_text": {}},
        "Reference Videos": {"rich_text": {}},
        "Generated With": {"rich_text": {}},
        "Local ID": {"number": {"format": "number"}},
    },
    "scripts": {
        "Idea": {"rich_text": {}},
        "Mode": {
            "select": {
                "options": [
                    {"name": "hook", "color": "yellow"},
                    {"name": "outline", "color": "orange"},
                    {"name": "full", "color": "green"},
                ]
            }
        },
        "Pillar": {"rich_text": {}},
        "Status": {
            "select": {
                "options": [
                    {"name": "draft", "color": "gray"},
                    {"name": "final", "color": "green"},
                    {"name": "published", "color": "blue"},
                ]
            }
        },
        "Body": {"rich_text": {}},
        "Generated With": {"rich_text": {}},
        "Local ID": {"number": {"format": "number"}},
    },
    "repurpose": {
        "Source Video URL": {"url": {}},
        "Output Type": {
            "select": {
                "options": [
                    {"name": "linkedin_post", "color": "blue"},
                    {"name": "short_stack", "color": "purple"},
                ]
            }
        },
        "Length Variant": {"rich_text": {}},
        "Body": {"rich_text": {}},
        "Segments": {"rich_text": {}},
        "EDL Path": {"rich_text": {}},
        "Status": {
            "select": {
                "options": [
                    {"name": "pending", "color": "gray"},
                    {"name": "done", "color": "green"},
                ]
            }
        },
        "Local ID": {"number": {"format": "number"}},
    },
}


class _TokenBucket:
    """Throttle to at most `rate` calls per second."""

    def __init__(self, rate: float = 3.0) -> None:
        self._min_interval = 1.0 / rate
        self._lock = asyncio.Lock()
        self._last: float = 0.0

    async def acquire(self) -> None:
        async with self._lock:
            wait = self._min_interval - (time.monotonic() - self._last)
            if wait > 0:
                await asyncio.sleep(wait)
            self._last = time.monotonic()


_bucket = _TokenBucket()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _save_setting(db: Session, key: str, value: str) -> None:
    row = db.get(Setting, key)
    if row:
        row.value = value
        row.updated_at = _now()
    else:
        row = Setting(key=key, value=value, updated_at=_now())
    db.add(row)


class InitResult:
    def __init__(self, db_ids: dict[str, str], created: list[str], existing: list[str]) -> None:
        self.db_ids = db_ids
        self.created = created
        self.existing = existing


async def initialize_dbs(token: str, parent_page_id: str, db: Session) -> InitResult:
    """
    Idempotently create the 3 Notion DBs under parent_page_id.
    Scans existing children first; only creates what's missing.
    """
    page_id = extract_page_id(parent_page_id)
    client = AsyncClient(auth=token)
    try:
        existing_map = await _find_existing_dbs(client, page_id)
        db_ids: dict[str, str] = dict(existing_map)
        created: list[str] = []

        for key, canonical_name in _DB_NAMES.items():
            if key in existing_map:
                continue
            await _bucket.acquire()
            resp = await client.databases.create(
                parent={"type": "page_id", "page_id": page_id},
                title=[{"type": "text", "text": {"content": canonical_name}}],
                properties={"Title": {"title": {}}, **_DB_SCHEMAS[key]},
            )
            db_ids[key] = resp["id"]
            created.append(key)

        for key, db_id in db_ids.items():
            _save_setting(db, _SETTING_KEYS[key], db_id)
        db.commit()

        return InitResult(
            db_ids=db_ids,
            created=created,
            existing=list(existing_map.keys()),
        )
    finally:
        await client.aclose()


async def _find_existing_dbs(client: AsyncClient, parent_page_id: str) -> dict[str, str]:
    """Return {key: db_id} for any of our 3 canonical DBs already under parent_page_id."""
    found: dict[str, str] = {}
    cursor: str | None = None

    while True:
        await _bucket.acquire()
        kwargs: dict[str, Any] = {"block_id": parent_page_id, "page_size": 100}
        if cursor:
            kwargs["start_cursor"] = cursor
        resp = await client.blocks.children.list(**kwargs)

        for block in resp.get("results", []):
            if block.get("type") != "child_database":
                continue
            title = block["child_database"].get("title", "")
            for key, canonical_name in _DB_NAMES.items():
                if title == canonical_name:
                    found[key] = block["id"]
                    break

        cursor = resp.get("next_cursor")
        if not cursor:
            break

    return found


async def sync_stub() -> dict[str, Any]:
    """Full Notion sync implemented in M9."""
    return {"synced": 0, "skipped": 0, "errors": []}


def _chunk_rich_text(text: str, max_len: int = 1900) -> list[dict]:
    """Split text into Notion rich_text array. Each object ≤ max_len chars."""
    if not text:
        return [{"type": "text", "text": {"content": ""}}]
    chunks = []
    while text:
        chunks.append({"type": "text", "text": {"content": text[:max_len]}})
        text = text[max_len:]
    return chunks


async def push_idea(token: str, db_id: str, idea: Any, pillar_name: str = "") -> str:
    """Create a page in the Ideas DB. Returns Notion page ID."""
    import json as _json

    client = AsyncClient(auth=token)
    try:
        hooks = _json.loads(getattr(idea, "hook_variants_json", "[]") or "[]")
        hooks_text = "\n".join(f"• {h}" for h in hooks)

        ref_ids = _json.loads(getattr(idea, "reference_video_ids_json", "[]") or "[]")
        ref_text = ", ".join(ref_ids) if ref_ids else ""

        properties: dict[str, Any] = {
            "Title": {"title": [{"type": "text", "text": {"content": (idea.title or "")[:2000]}}]},
            "Status": {"select": {"name": idea.status or "draft"}},
            "Hooks": {"rich_text": _chunk_rich_text(hooks_text)},
            "Angle": {"rich_text": _chunk_rich_text(idea.angle or "")},
            "Generated With": {
                "rich_text": [{"type": "text", "text": {"content": (idea.generated_with_model or "")[:200]}}]
            },
            "Local ID": {"number": idea.id},
        }
        if ref_text:
            properties["Reference Videos"] = {"rich_text": _chunk_rich_text(ref_text)}
        if pillar_name:
            properties["Pillar"] = {"select": {"name": pillar_name[:100]}}

        await _bucket.acquire()
        resp = await client.pages.create(
            parent={"database_id": db_id},
            properties=properties,
        )
        return resp["id"]
    finally:
        await client.aclose()


async def update_idea_notion(token: str, page_id: str, idea: Any, pillar_name: str = "") -> None:
    """Update Status, Hooks, Angle on an existing Notion idea page."""
    import json as _json

    client = AsyncClient(auth=token)
    try:
        hooks = _json.loads(getattr(idea, "hook_variants_json", "[]") or "[]")
        hooks_text = "\n".join(f"• {h}" for h in hooks)

        properties: dict[str, Any] = {
            "Title": {"title": [{"type": "text", "text": {"content": (idea.title or "")[:2000]}}]},
            "Status": {"select": {"name": idea.status or "draft"}},
            "Hooks": {"rich_text": _chunk_rich_text(hooks_text)},
            "Angle": {"rich_text": _chunk_rich_text(idea.angle or "")},
        }
        if pillar_name:
            properties["Pillar"] = {"select": {"name": pillar_name[:100]}}

        await _bucket.acquire()
        await client.pages.update(page_id=page_id, properties=properties)
    finally:
        await client.aclose()


async def push_script(token: str, db_id: str, script: Any, idea: Any) -> str:
    """Create a page in the Approved Scripts DB. Returns Notion page ID."""
    client = AsyncClient(auth=token)
    try:
        title = (idea.title if idea else "") or "Untitled"
        idea_ref = f"Idea: {idea.title}" if idea else ""

        properties: dict[str, Any] = {
            "Title": {"title": [{"type": "text", "text": {"content": title[:2000]}}]},
            "Mode": {"select": {"name": script.mode or "full"}},
            "Status": {"select": {"name": "draft"}},
            "Idea": {"rich_text": [{"type": "text", "text": {"content": idea_ref[:2000]}}]},
            "Generated With": {
                "rich_text": [{"type": "text", "text": {"content": (script.generated_with_model or "")[:200]}}]
            },
            "Local ID": {"number": script.id},
            "Body": {"rich_text": _chunk_rich_text((script.body_md or "")[:5000])},
        }

        await _bucket.acquire()
        resp = await client.pages.create(
            parent={"database_id": db_id},
            properties=properties,
        )
        return resp["id"]
    finally:
        await client.aclose()


async def update_script_notion(token: str, page_id: str, script: Any, idea: Any) -> None:
    """Update Body on an existing Notion script page."""
    client = AsyncClient(auth=token)
    try:
        properties: dict[str, Any] = {
            "Body": {"rich_text": _chunk_rich_text((script.body_md or "")[:5000])},
        }
        await _bucket.acquire()
        await client.pages.update(page_id=page_id, properties=properties)
    finally:
        await client.aclose()
