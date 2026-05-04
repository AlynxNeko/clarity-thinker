from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session, select

from app.deps import get_db
from app.models import BrandVoiceRule, BrandVoiceSample, BrandVoiceExtracted
from app.schemas.brand_voice import (
    BrandVoiceRulesUpdate,
    BrandVoiceSamplesAdd,
    BrandVoiceDataResponse,
    BrandVoiceSampleResponse,
)

router = APIRouter(prefix="/brand-voice", tags=["brand-voice"])


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


@router.get("", response_model=BrandVoiceDataResponse)
def get_brand_voice(db: Session = Depends(get_db)):
    rule = db.get(BrandVoiceRule, 1)
    samples = db.exec(select(BrandVoiceSample).order_by(BrandVoiceSample.id)).all()
    extracted = db.get(BrandVoiceExtracted, 1)
    return BrandVoiceDataResponse(
        rules=rule.rules_md if rule else "",
        samples=[BrandVoiceSampleResponse.model_validate(s) for s in samples],
        extracted_rules=extracted.derived_rules_md if extracted else None,
        last_extracted_at=extracted.extracted_at if extracted else None,
    )


@router.put("/rules")
def update_rules(body: BrandVoiceRulesUpdate, db: Session = Depends(get_db)):
    now = _now()
    rule = db.get(BrandVoiceRule, 1)
    if rule:
        rule.rules_md = body.rules
        rule.updated_at = now
    else:
        rule = BrandVoiceRule(id=1, rules_md=body.rules, updated_at=now)
    db.add(rule)
    db.commit()
    return {"ok": True}


@router.post("/samples", status_code=201)
def add_samples(body: BrandVoiceSamplesAdd, db: Session = Depends(get_db)):
    now = _now()
    for s in body.samples:
        sample = BrandVoiceSample(
            title=s.title,
            body=s.body,
            source=s.source or "manual_paste",
            source_video_id=s.source_video_id,
            created_at=now,
        )
        db.add(sample)
    db.commit()
    return {"ok": True}


@router.delete("/samples/{sample_id}", status_code=204)
def delete_sample(sample_id: int, db: Session = Depends(get_db)):
    sample = db.get(BrandVoiceSample, sample_id)
    if sample is None:
        raise HTTPException(status_code=404, detail="Sample not found")
    db.delete(sample)
    db.commit()
