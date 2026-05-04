import json
import uuid
from anthropic import AsyncAnthropic
from sqlmodel import Session, select

from app.config import get_settings
from app.models import ResearchCache, Pillar
from app.services.brand_voice_builder import compose as build_prompt


def _extract_competitor_insights(research_rows: list) -> list[str]:
    insights: list[str] = []
    for row in research_rows:
        if row.structure_json:
            try:
                struct = json.loads(row.structure_json)
                if struct.get("hook"):
                    insights.append(f"Hook pattern seen: {str(struct['hook'])[:120]}")
            except Exception:
                pass
        if row.hot_moments_json:
            try:
                moments = json.loads(row.hot_moments_json)
                for m in moments[:2]:
                    if m.get("description"):
                        insights.append(f"High-engagement moment: {str(m['description'])[:100]}")
            except Exception:
                pass
    return insights[:10]


async def generate_ideas(
    pillar_ids: list[int],
    reference_video_ids: list[str],
    count: int,
    db: Session,
) -> list[dict]:
    """
    Haiku ideation with brand-voice prompt caching.
    Returns list of {temp_id, title, hooks, angle} dicts.
    """
    settings = get_settings()
    client = AsyncAnthropic(api_key=settings.anthropic_api_key)

    pillars = db.exec(select(Pillar).where(Pillar.id.in_(pillar_ids))).all()
    pillar_names = [p.name for p in pillars]

    research_rows: list[ResearchCache] = []
    for vid_id in reference_video_ids:
        row = db.get(ResearchCache, vid_id)
        if row:
            research_rows.append(row)
    competitor_insights = _extract_competitor_insights(research_rows)

    system_prompt = build_prompt("ideation", db, competitor_insights)

    pillar_context = ", ".join(pillar_names) if pillar_names else "general content"
    user_msg = (
        f"Generate exactly {count} video ideas for the content pillar(s): {pillar_context}.\n\n"
        f"Each idea must have:\n"
        f"- title: specific, not generic\n"
        f"- hooks: 2–3 distinct opening lines (first sentence / scroll-stopper variants)\n"
        f"- angle: 1–2 sentences on the unique insight or narrative frame that makes this idea "
        f"worth making\n\n"
        f"No generic ideas. Every idea needs a specific angle a 10k–500k YouTuber hasn't overdone."
    )

    response = await client.messages.create(
        model=settings.haiku_model,
        max_tokens=2500,
        system=[{"type": "text", "text": system_prompt, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": user_msg}],
    )

    raw = response.content[0].text.strip()
    # Strip markdown fences if model wraps anyway
    if raw.startswith("```"):
        parts = raw.split("```")
        raw = parts[1] if len(parts) > 1 else raw
        if raw.startswith("json\n"):
            raw = raw[5:]
        raw = raw.strip()

    parsed = json.loads(raw)
    ideas_raw = parsed.get("ideas", [])

    result: list[dict] = []
    for idea in ideas_raw:
        result.append({
            "temp_id": str(uuid.uuid4()),
            "title": idea.get("title", ""),
            "hooks": idea.get("hooks", []),
            "angle": idea.get("angle", ""),
        })
    return result
