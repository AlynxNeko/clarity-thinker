from typing import Optional
from pydantic import BaseModel


class GenerateScriptRequest(BaseModel):
    idea_id: int
    mode: str  # hook | outline | full
    reference_video_ids: list[str] = []


class ScriptResponse(BaseModel):
    id: int
    idea_id: Optional[int] = None
    idea_title: Optional[str] = None
    mode: str
    body_md: str
    notion_page_id: Optional[str] = None
    generated_with_model: Optional[str] = None
    reference_video_ids: list[str]
    created_at: str
    updated_at: str


class ScriptPatch(BaseModel):
    body_md: Optional[str] = None
