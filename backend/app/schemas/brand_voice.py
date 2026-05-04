from typing import Optional
from pydantic import BaseModel


class BrandVoiceRulesUpdate(BaseModel):
    rules: str


class BrandVoiceSampleInput(BaseModel):
    title: Optional[str] = None
    body: str
    source: Optional[str] = "manual_paste"
    source_video_id: Optional[str] = None


class BrandVoiceSamplesAdd(BaseModel):
    samples: list[BrandVoiceSampleInput]


class BrandVoiceSampleResponse(BaseModel):
    id: int
    title: Optional[str]
    body: str
    source: str
    source_video_id: Optional[str]
    created_at: str

    model_config = {"from_attributes": True}


class BrandVoiceDataResponse(BaseModel):
    rules: str
    samples: list[BrandVoiceSampleResponse]
    extracted_rules: Optional[str] = None
    last_extracted_at: Optional[str] = None
