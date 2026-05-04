import json
import asyncio
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.deps import get_db, get_cfg
from app.config import Settings
from app.models import Idea, Pillar, Setting
from app.schemas.ideas import (
    GenerateIdeasRequest,
    GenerateIdeasResponse,
    GeneratedIdea,
    DecideIdeasRequest,
    IdeaResponse,
    IdeaPatch,
)
from app.services.ideation import generate_ideas as svc_generate

router = APIRouter(prefix="/ideas", tags=["ideas"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_response(idea: Idea) -> IdeaResponse:
    return IdeaResponse(
        id=idea.id,
        pillar_id=idea.pillar_id,
        title=idea.title,
        hook_variants=json.loads(idea.hook_variants_json or "[]"),
        angle=idea.angle,
        reference_video_ids=json.loads(idea.reference_video_ids_json or "[]"),
        status=idea.status,
        notion_page_id=idea.notion_page_id,
        generated_with_model=idea.generated_with_model,
        created_at=idea.created_at,
        updated_at=idea.updated_at,
    )


@router.post("/generate")
async def generate(
    body: GenerateIdeasRequest,
    db: Session = Depends(get_db),
    cfg: Settings = Depends(get_cfg),
):
    if not cfg.anthropic_api_key:
        raise HTTPException(status_code=400, detail="Anthropic API key not configured")

    try:
        ideas = await svc_generate(
            pillar_ids=body.pillar_ids,
            reference_video_ids=body.reference_video_ids,
            count=body.count,
            db=db,
        )
    except json.JSONDecodeError as e:
        raise HTTPException(status_code=500, detail=f"Model returned invalid JSON: {e}")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    pillars = db.exec(select(Pillar).where(Pillar.id.in_(body.pillar_ids))).all()
    pillar_names = [p.name for p in pillars]

    return GenerateIdeasResponse(
        ideas=[GeneratedIdea(**i) for i in ideas],
        pillar_names=pillar_names,
    )


@router.post("/decide", status_code=201)
async def decide(
    body: DecideIdeasRequest,
    db: Session = Depends(get_db),
    cfg: Settings = Depends(get_cfg),
):
    now = _now()
    saved_ids: list[int] = []

    for item in body.ideas:
        idea = Idea(
            pillar_id=item.pillar_id,
            title=item.title,
            hook_variants_json=json.dumps(item.hooks),
            angle=item.angle,
            reference_video_ids_json=json.dumps(item.reference_video_ids),
            status=item.status,
            generated_with_model=cfg.haiku_model,
            created_at=now,
            updated_at=now,
        )
        db.add(idea)
        db.flush()
        saved_ids.append(idea.id)

    db.commit()

    # Fire-and-forget Notion push for all decided ideas
    if cfg.notion_token:
        notion_db_id = _get_setting(db, "notion_ideas_db_id")
        if notion_db_id:
            idea_objs = [db.get(Idea, i) for i in saved_ids]
            idea_objs = [i for i in idea_objs if i]
            pillar_map = _build_pillar_map(db)
            asyncio.create_task(
                _push_all_to_notion(cfg.notion_token, notion_db_id, idea_objs, pillar_map)
            )

    return {"saved": len(saved_ids), "ids": saved_ids}


async def _push_all_to_notion(
    token: str,
    db_id: str,
    ideas: list[Idea],
    pillar_map: dict[int, str],
) -> None:
    from app.services.notion_client import push_idea
    from app.db import engine
    from sqlmodel import Session as S

    for idea in ideas:
        try:
            pillar_name = pillar_map.get(idea.pillar_id, "") if idea.pillar_id else ""
            page_id = await push_idea(token, db_id, idea, pillar_name)
            with S(engine) as s:
                row = s.get(Idea, idea.id)
                if row:
                    row.notion_page_id = page_id
                    s.add(row)
                    s.commit()
        except Exception:
            pass  # local persist already succeeded; Notion failure is non-blocking


def _get_setting(db: Session, key: str) -> Optional[str]:
    row = db.get(Setting, key)
    return row.value if row else None


def _build_pillar_map(db: Session) -> dict[int, str]:
    pillars = db.exec(select(Pillar)).all()
    return {p.id: p.name for p in pillars if p.id is not None}


@router.get("")
def list_ideas(
    status: Optional[str] = None,
    pillar_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    stmt = select(Idea)
    if status:
        stmt = stmt.where(Idea.status == status)
    if pillar_id:
        stmt = stmt.where(Idea.pillar_id == pillar_id)
    ideas = db.exec(stmt.order_by(Idea.id.desc())).all()
    return [_to_response(i) for i in ideas]


@router.patch("/{idea_id}")
async def patch_idea(
    idea_id: int,
    body: IdeaPatch,
    db: Session = Depends(get_db),
    cfg: Settings = Depends(get_cfg),
):
    idea = db.get(Idea, idea_id)
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")

    if body.title is not None:
        idea.title = body.title
    if body.hook_variants is not None:
        idea.hook_variants_json = json.dumps(body.hook_variants)
    if body.angle is not None:
        idea.angle = body.angle
    if body.status is not None:
        idea.status = body.status
    if body.pillar_id is not None:
        idea.pillar_id = body.pillar_id
    idea.updated_at = _now()

    db.add(idea)
    db.commit()
    db.refresh(idea)

    if idea.notion_page_id and cfg.notion_token:
        pillar_map = _build_pillar_map(db)
        pillar_name = pillar_map.get(idea.pillar_id, "") if idea.pillar_id else ""
        asyncio.create_task(
            _update_idea_notion_bg(cfg.notion_token, idea.notion_page_id, idea, pillar_name)
        )

    return _to_response(idea)


async def _update_idea_notion_bg(
    token: str, page_id: str, idea: Idea, pillar_name: str
) -> None:
    from app.services.notion_client import update_idea_notion
    try:
        await update_idea_notion(token, page_id, idea, pillar_name)
    except Exception:
        pass
