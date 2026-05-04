from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.deps import get_db, get_cfg
from app.config import Settings
from app.schemas.notion_admin import NotionInitResponse, NotionSyncResponse
from app.services import notion_client as svc

router = APIRouter(prefix="/notion", tags=["notion"])


@router.post("/initialize", response_model=NotionInitResponse)
async def initialize_notion_dbs(
    cfg: Settings = Depends(get_cfg),
    db: Session = Depends(get_db),
):
    if not cfg.notion_token:
        raise HTTPException(status_code=422, detail="NOTION_TOKEN is not set.")
    if not cfg.notion_parent_page_id:
        raise HTTPException(status_code=422, detail="NOTION_PARENT_PAGE_ID is not set.")

    try:
        result = await svc.initialize_dbs(cfg.notion_token, cfg.notion_parent_page_id, db)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Notion API error: {exc}") from exc

    return NotionInitResponse(
        ok=True,
        created=result.created,
        existing=result.existing,
        db_ids=result.db_ids,
    )


@router.post("/sync", response_model=NotionSyncResponse)
async def sync_notion():
    data = await svc.sync_stub()
    return NotionSyncResponse(**data)
