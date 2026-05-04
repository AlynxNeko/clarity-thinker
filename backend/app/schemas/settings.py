from typing import Optional
from pydantic import BaseModel


class KeyStatus(BaseModel):
    is_set: bool
    preview: str


class SettingsStatusResponse(BaseModel):
    youtube_api_key: KeyStatus
    anthropic_api_key: KeyStatus
    openai_api_key: KeyStatus
    notion_token: KeyStatus
    notion_parent_page_id: KeyStatus
    youtube_channel_url: KeyStatus
    linkedin_url: KeyStatus
    notion_dbs_initialized: bool


class KeysUpdateRequest(BaseModel):
    youtube_api_key: Optional[str] = None
    anthropic_api_key: Optional[str] = None
    openai_api_key: Optional[str] = None
    notion_token: Optional[str] = None
    notion_parent_page_id: Optional[str] = None
    youtube_channel_url: Optional[str] = None
    linkedin_url: Optional[str] = None


class SocialLinksResponse(BaseModel):
    youtube_channel_url: str
    linkedin_url: str


class RepurposePrefs(BaseModel):
    linkedin_count: int = 3
    linkedin_length_variants: list[str] = ["short", "medium", "long"]
    shorts_count_default: int = 4
    shorts_min_sec: int = 30
    shorts_max_sec: int = 90
    project_fps: int = 30
    whisper_daily_budget_usd: float = 5.0
