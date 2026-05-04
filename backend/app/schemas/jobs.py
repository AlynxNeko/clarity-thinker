from typing import Optional
from pydantic import BaseModel


class JobResponse(BaseModel):
    id: str
    type: str
    status: str
    progress_pct: int
    progress_msg: Optional[str]
    result_json: Optional[str]
    error: Optional[str]
    created_at: str
    started_at: Optional[str]
    finished_at: Optional[str]

    model_config = {"from_attributes": True}
