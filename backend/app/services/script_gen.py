import json
from typing import AsyncIterator
from anthropic import AsyncAnthropic
from sqlmodel import Session

from app.config import get_settings
from app.models import Idea, Pillar, ResearchCache
from app.services.brand_voice_builder import compose as build_prompt

_MODE_INSTRUCTIONS = {
    "hook": (
        "Write ONLY the hook — one opening sentence (≤15 words) that stops the scroll and "
        "creates a knowledge gap. Nothing else."
    ),
    "outline": (
        "Write a structured outline: hook + 3–5 bullet pivots (Claim → Proof → Transition) "
        "+ payoff + CTA. No full prose."
    ),
    "full": (
        "Write the full script: hook → body (3–5 pivots) → payoff → CTA. "
        "Target 600–900 words. No filler sentences."
    ),
}


async def stream_script(
    idea: Idea,
    mode: str,
    reference_video_ids: list[str],
    db: Session,
) -> AsyncIterator[str]:
    """
    Streams script tokens for the given idea and mode.
    Caller accumulates chunks and persists on completion.
    """
    settings = get_settings()
    client = AsyncAnthropic(api_key=settings.anthropic_api_key)

    pillar_name = ""
    if idea.pillar_id:
        pillar = db.get(Pillar, idea.pillar_id)
        if pillar:
            pillar_name = pillar.name

    research_rows: list[ResearchCache] = []
    for vid_id in reference_video_ids:
        row = db.get(ResearchCache, vid_id)
        if row:
            research_rows.append(row)

    system_prompt = build_prompt("scripting", db)

    hook_variants = json.loads(idea.hook_variants_json or "[]")
    hooks_text = "\n".join(f"  - {h}" for h in hook_variants) if hook_variants else "  (none)"

    ref_context = ""
    for row in research_rows[:2]:
        if row.structure_json:
            try:
                struct = json.loads(row.structure_json)
                if struct.get("hook"):
                    ref_context += f"\nReference hook pattern: {str(struct['hook'])[:150]}"
            except Exception:
                pass

    user_msg = (
        f"Content pillar: {pillar_name or 'General'}\n"
        f"Idea title: {idea.title}\n"
        f"Approved hooks to build from:\n{hooks_text}\n"
        f"Angle: {idea.angle or '(none)'}\n"
        f"{ref_context}\n\n"
        f"Mode: {mode}\n"
        f"{_MODE_INSTRUCTIONS[mode]}"
    )

    async with client.messages.stream(
        model=settings.sonnet_model,
        max_tokens=2000,
        system=[{"type": "text", "text": system_prompt, "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": user_msg}],
    ) as stream:
        async for text in stream.text_stream:
            yield text
