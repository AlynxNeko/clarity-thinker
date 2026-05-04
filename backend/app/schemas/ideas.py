from typing import Optional
from pydantic import BaseModel


class GenerateIdeasRequest(BaseModel):
    pillar_ids: list[int]
    reference_video_ids: list[str] = []
    count: int = 10


class GeneratedIdea(BaseModel):
    temp_id: str
    title: str
    hooks: list[str]
    angle: str


class GenerateIdeasResponse(BaseModel):
    ideas: list[GeneratedIdea]
    pillar_names: list[str]


class IdeaDecisionItem(BaseModel):
    temp_id: str
    status: str  # approved | rejected | edited
    title: str
    hooks: list[str]
    angle: str
    pillar_id: Optional[int] = None
    reference_video_ids: list[str] = []


class DecideIdeasRequest(BaseModel):
    ideas: list[IdeaDecisionItem]


class IdeaResponse(BaseModel):
    id: int
    pillar_id: Optional[int] = None
    title: str
    hook_variants: list[str]
    angle: Optional[str] = None
    reference_video_ids: list[str]
    status: str
    notion_page_id: Optional[str] = None
    generated_with_model: Optional[str] = None
    created_at: str
    updated_at: str


class IdeaPatch(BaseModel):
    title: Optional[str] = None
    hook_variants: Optional[list[str]] = None
    angle: Optional[str] = None
    status: Optional[str] = None
    pillar_id: Optional[int] = None
