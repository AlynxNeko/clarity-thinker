import asyncio
import json
import uuid
from datetime import datetime, timezone
from typing import Any, Callable, Coroutine

from sqlmodel import Session
from app.db import engine
from app.models import Job


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_job(job_type: str, input_data: dict) -> str:
    job_id = str(uuid.uuid4())
    with Session(engine) as session:
        job = Job(
            id=job_id,
            type=job_type,
            status="queued",
            input_json=json.dumps(input_data),
            created_at=_now(),
        )
        session.add(job)
        session.commit()
    return job_id


def _set_status(job_id: str, **fields) -> None:
    with Session(engine) as session:
        job = session.get(Job, job_id)
        if job:
            for k, v in fields.items():
                setattr(job, k, v)
            session.add(job)
            session.commit()


async def run_job(
    job_id: str,
    coro: Coroutine[Any, Any, Any],
    on_progress: Callable[[int, str], None] | None = None,
) -> None:
    _set_status(job_id, status="running", started_at=_now())
    try:
        result = await coro
        _set_status(
            job_id,
            status="done",
            result_json=json.dumps(result) if result is not None else "{}",
            finished_at=_now(),
            progress_pct=100,
        )
    except Exception as exc:
        _set_status(job_id, status="error", error=str(exc), finished_at=_now())


def dispatch(job_id: str, coro: Coroutine[Any, Any, Any]) -> None:
    """Fire-and-forget: schedule coro on the running event loop."""
    asyncio.create_task(run_job(job_id, coro))
