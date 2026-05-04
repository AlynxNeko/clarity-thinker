import json
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlmodel import Session

from app.deps import get_db, get_cfg
from app.config import Settings, reload_settings
from app.services.env_writer import upsert_keys as _write_keys
from app.models import Setting
from app.schemas.settings import (
    SettingsStatusResponse,
    KeyStatus,
    KeysUpdateRequest,
    SocialLinksResponse,
    RepurposePrefs,
)

router = APIRouter(prefix="/settings", tags=["settings"])

ENV_KEY_MAP = {
    "youtube_api_key": "YOUTUBE_API_KEY",
    "anthropic_api_key": "ANTHROPIC_API_KEY",
    "openai_api_key": "OPENAI_API_KEY",
    "notion_token": "NOTION_TOKEN",
    "notion_parent_page_id": "NOTION_PARENT_PAGE_ID",
    "youtube_channel_url": "YOUTUBE_CHANNEL_URL",
    "linkedin_url": "LINKEDIN_URL",
}

_DEFAULT_PREFS = RepurposePrefs()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _key_status(value: str) -> KeyStatus:
    if value:
        return KeyStatus(is_set=True, preview=f"...{value[-4:]}")
    return KeyStatus(is_set=False, preview="")


@router.get("/status", response_model=SettingsStatusResponse)
def get_status(cfg: Settings = Depends(get_cfg), db: Session = Depends(get_db)):
    notion_ids = [
        db.get(Setting, "notion_ideas_db_id"),
        db.get(Setting, "notion_scripts_db_id"),
        db.get(Setting, "notion_repurpose_db_id"),
    ]
    notion_initialized = all(s is not None and s.value for s in notion_ids)
    return SettingsStatusResponse(
        youtube_api_key=_key_status(cfg.youtube_api_key),
        anthropic_api_key=_key_status(cfg.anthropic_api_key),
        openai_api_key=_key_status(cfg.openai_api_key),
        notion_token=_key_status(cfg.notion_token),
        notion_parent_page_id=_key_status(cfg.notion_parent_page_id),
        youtube_channel_url=_key_status(cfg.youtube_channel_url),
        linkedin_url=_key_status(cfg.linkedin_url),
        notion_dbs_initialized=notion_initialized,
    )


@router.put("/keys")
def update_keys(body: KeysUpdateRequest):
    updates: dict[str, str] = {}
    for field, env_key in ENV_KEY_MAP.items():
        val = getattr(body, field, None)
        if val is not None:
            updates[env_key] = val
    if updates:
        _write_keys(updates)
        reload_settings()
    return {"ok": True}


@router.get("/social", response_model=SocialLinksResponse)
def get_social(cfg: Settings = Depends(get_cfg)):
    return SocialLinksResponse(
        youtube_channel_url=cfg.youtube_channel_url,
        linkedin_url=cfg.linkedin_url,
    )


@router.get("/repurpose-prefs", response_model=RepurposePrefs)
def get_repurpose_prefs(db: Session = Depends(get_db)):
    row = db.get(Setting, "repurpose_prefs_json")
    if row is None:
        return _DEFAULT_PREFS
    return RepurposePrefs(**json.loads(row.value))


@router.put("/repurpose-prefs")
def update_repurpose_prefs(body: RepurposePrefs, db: Session = Depends(get_db)):
    row = db.get(Setting, "repurpose_prefs_json")
    if row:
        row.value = body.model_dump_json()
        row.updated_at = _now()
    else:
        row = Setting(key="repurpose_prefs_json", value=body.model_dump_json(), updated_at=_now())
    db.add(row)
    db.commit()
    return {"ok": True}
