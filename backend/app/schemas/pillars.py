from typing import Optional
from pydantic import BaseModel


class PillarCreate(BaseModel):
    name: str
    description: Optional[str] = None


class PillarUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class PillarResponse(BaseModel):
    id: int
    name: str
    description: Optional[str]
    is_archived: bool
    created_at: str

    model_config = {"from_attributes": True}
