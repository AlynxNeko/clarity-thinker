import asyncio
import json
from datetime import datetime, timezone
from typing import Optional, AsyncIterator
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlmodel import Session, select

from app.deps import get_db, get_cfg
from app.config import Settings
from app.models import Idea, Script, Setting
from app.schemas.scripts import GenerateScriptRequest, ScriptResponse, ScriptPatch
from app.services.script_gen import stream_script

router = APIRouter(prefix="/scripts", tags=["scripts"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _to_response(script: Script, idea: Optional[Idea] = None) -> ScriptResponse:
    return ScriptResponse(
        id=script.id,
        idea_id=script.idea_id,
        idea_title=idea.title if idea else None,
        mode=script.mode,
        body_md=script.body_md,
        notion_page_id=script.notion_page_id,
        generated_with_model=script.generated_with_model,
        reference_video_ids=json.loads(script.reference_video_ids_json or "[]"),
        created_at=script.created_at,
        updated_at=script.updated_at,
    )


@router.get("/idea-options")
def get_idea_options(db: Session = Depends(get_db)):
    ideas = db.exec(
        select(Idea).where(Idea.status == "approved").order_by(Idea.id.desc())
    ).all()
    return [
        {
            "id": i.id,
            "title": i.title,
            "pillar_id": i.pillar_id,
            "hooks": json.loads(i.hook_variants_json or "[]"),
            "angle": i.angle,
            "status": i.status,
        }
        for i in ideas
    ]


@router.post("/generate")
async def generate_script(
    body: GenerateScriptRequest,
    db: Session = Depends(get_db),
    cfg: Settings = Depends(get_cfg),
):
    if not cfg.anthropic_api_key:
        raise HTTPException(status_code=400, detail="Anthropic API key not configured")

    if body.mode not in ("hook", "outline", "full"):
        raise HTTPException(status_code=400, detail="mode must be hook, outline, or full")

    idea = db.get(Idea, body.idea_id)
    if not idea:
        raise HTTPException(status_code=404, detail="Idea not found")

    now = _now()
    script = Script(
        idea_id=idea.id,
        mode=body.mode,
        body_md="",
        generated_with_model=cfg.sonnet_model,
        reference_video_ids_json=json.dumps(body.reference_video_ids),
        created_at=now,
        updated_at=now,
    )
    db.add(script)
    db.commit()
    db.refresh(script)
    script_id = script.id

    # Capture these before the session might close
    notion_token = cfg.notion_token

    async def event_stream() -> AsyncIterator[bytes]:
        from app.db import engine
        from sqlmodel import Session as DBSession

        full_text = ""
        error_occurred = False

        try:
            async for chunk in stream_script(idea, body.mode, body.reference_video_ids, db):
                full_text += chunk
                yield f"data: {json.dumps({'text': chunk})}\n\n".encode()
        except Exception as e:
            error_occurred = True
            yield f"data: {json.dumps({'error': str(e)})}\n\n".encode()

        # Persist whatever we have (full text or partial on error)
        with DBSession(engine) as s:
            row = s.get(Script, script_id)
            if row:
                row.body_md = full_text
                row.updated_at = _now()
                s.add(row)
                s.commit()

        if error_occurred or not full_text:
            return

        # Push to Notion on successful completion
        if notion_token:
            with DBSession(engine) as s:
                notion_scripts_db_id = _get_setting_raw(s, "notion_scripts_db_id")
                if notion_scripts_db_id:
                    script_row = s.get(Script, script_id)
                    idea_row = s.get(Idea, body.idea_id)
                    if script_row and idea_row:
                        try:
                            from app.services.notion_client import push_script as notion_push
                            page_id = await notion_push(
                                notion_token,
                                notion_scripts_db_id,
                                script_row,
                                idea_row,
                            )
                            script_row.notion_page_id = page_id
                            s.add(script_row)
                            s.commit()
                        except Exception:
                            pass

        yield f"data: {json.dumps({'done': True, 'script_id': script_id})}\n\n".encode()

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _get_setting_raw(db: Session, key: str) -> Optional[str]:
    row = db.get(Setting, key)
    return row.value if row else None


@router.get("")
def list_scripts(
    idea_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    stmt = select(Script)
    if idea_id is not None:
        stmt = stmt.where(Script.idea_id == idea_id)
    scripts = db.exec(stmt.order_by(Script.id.desc())).all()
    result = []
    for s in scripts:
        idea = db.get(Idea, s.idea_id) if s.idea_id else None
        result.append(_to_response(s, idea))
    return result


@router.get("/{script_id}")
def get_script(script_id: int, db: Session = Depends(get_db)):
    script = db.get(Script, script_id)
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")
    idea = db.get(Idea, script.idea_id) if script.idea_id else None
    return _to_response(script, idea)


@router.patch("/{script_id}")
async def patch_script(
    script_id: int,
    body: ScriptPatch,
    db: Session = Depends(get_db),
    cfg: Settings = Depends(get_cfg),
):
    script = db.get(Script, script_id)
    if not script:
        raise HTTPException(status_code=404, detail="Script not found")

    if body.body_md is not None:
        script.body_md = body.body_md
    script.updated_at = _now()

    db.add(script)
    db.commit()
    db.refresh(script)

    if script.notion_page_id and cfg.notion_token:
        idea = db.get(Idea, script.idea_id) if script.idea_id else None
        asyncio.create_task(
            _update_script_notion_bg(cfg.notion_token, script.notion_page_id, script, idea)
        )

    idea = db.get(Idea, script.idea_id) if script.idea_id else None
    return _to_response(script, idea)


async def _update_script_notion_bg(
    token: str,
    page_id: str,
    script: Script,
    idea: Optional[Idea],
) -> None:
    from app.services.notion_client import update_script_notion
    try:
        await update_script_notion(token, page_id, script, idea)
    except Exception:
        pass
