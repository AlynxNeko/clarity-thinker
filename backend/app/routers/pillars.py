from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.deps import get_db
from app.models import Pillar
from app.schemas.pillars import PillarCreate, PillarUpdate, PillarResponse

router = APIRouter(prefix="/pillars", tags=["pillars"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.get("", response_model=list[PillarResponse])
def list_pillars(db: Session = Depends(get_db)):
    return db.exec(
        select(Pillar).where(Pillar.is_archived == False).order_by(Pillar.name)  # noqa: E712
    ).all()


@router.post("", response_model=PillarResponse, status_code=201)
def create_pillar(body: PillarCreate, db: Session = Depends(get_db)):
    pillar = Pillar(name=body.name, description=body.description, created_at=_now())
    db.add(pillar)
    db.commit()
    db.refresh(pillar)
    return pillar


@router.put("/{pillar_id}", response_model=PillarResponse)
def update_pillar(pillar_id: int, body: PillarUpdate, db: Session = Depends(get_db)):
    pillar = db.get(Pillar, pillar_id)
    if pillar is None or pillar.is_archived:
        raise HTTPException(status_code=404, detail="Pillar not found")
    if body.name is not None:
        pillar.name = body.name
    if body.description is not None:
        pillar.description = body.description
    db.add(pillar)
    db.commit()
    db.refresh(pillar)
    return pillar


@router.delete("/{pillar_id}", status_code=204)
def delete_pillar(pillar_id: int, db: Session = Depends(get_db)):
    pillar = db.get(Pillar, pillar_id)
    if pillar is None:
        raise HTTPException(status_code=404, detail="Pillar not found")
    pillar.is_archived = True
    db.add(pillar)
    db.commit()
