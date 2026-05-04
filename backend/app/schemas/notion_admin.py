from pydantic import BaseModel


class NotionInitResponse(BaseModel):
    ok: bool
    created: list[str]
    existing: list[str]
    db_ids: dict[str, str]


class NotionSyncResponse(BaseModel):
    synced: int
    skipped: int
    errors: list[str]
