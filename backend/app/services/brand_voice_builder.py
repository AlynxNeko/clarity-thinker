from sqlmodel import Session, select
from app.models import BrandVoiceRule, BrandVoiceSample, BrandVoiceExtracted

_MAX_SAMPLE_CHARS = 12000  # ~3000 tokens

_ANTI_PATTERNS = """\
Anti-patterns (NEVER use):
- Emojis
- Filler words: "simply", "just", "literally", "basically", "actually"
- Engagement bait ("You won't believe...", "This will change your life")
- Hedge words: "maybe", "perhaps", "I think" — state things directly
- Filler sentences — every sentence must carry weight"""

_IDEATION_TAIL = """\
OUTPUT: Respond with ONLY valid JSON, no commentary, no markdown code fences.
{
  "ideas": [
    {
      "title": "string",
      "hooks": ["string", "string", "string"],
      "angle": "1–2 sentence angle"
    }
  ]
}"""

_SCRIPTING_TAIL = """\
OUTPUT: A complete script in this order (no section headers in the output):
1. Hook — one sentence ≤15 seconds, creates a knowledge gap, stops the scroll
2. Body — 3–5 pivots, each: Claim → proof → transition. No filler.
3. Payoff — resolves the hook's promise directly
4. CTA — one direct line, not generic"""


def compose(task: str, db: Session, competitor_insights: list[str] | None = None) -> str:
    """
    Build the brand-voice system prompt for ideation or scripting.
    task: "ideation" | "scripting"
    Returns: full system prompt string (passed to Anthropic with cache_control).
    """
    parts: list[str] = []

    rule = db.get(BrandVoiceRule, 1)
    if rule and rule.rules_md.strip():
        parts.append("# Hard Rules (non-negotiable)\n" + rule.rules_md.strip())

    extracted = db.get(BrandVoiceExtracted, 1)
    if extracted and extracted.derived_rules_md.strip():
        parts.append("# Derived Voice Rules (soft guidance)\n" + extracted.derived_rules_md.strip())

    samples = db.exec(select(BrandVoiceSample)).all()
    _prio = {"manual_paste": 0, "upload": 1, "auto_extracted": 2}
    samples_sorted = sorted(samples, key=lambda s: _prio.get(s.source, 9))

    if samples_sorted:
        budget = _MAX_SAMPLE_CHARS
        chunks: list[str] = []
        for s in samples_sorted:
            header = f"[{s.title}]" if s.title else "[Sample]"
            block = f"{header}\n{s.body.strip()}"
            if len(block) > budget:
                break
            chunks.append(block)
            budget -= len(block)
        if chunks:
            parts.append("# Voice Samples\n\n" + "\n\n---\n\n".join(chunks))

    parts.append(_ANTI_PATTERNS)

    if competitor_insights:
        insight_lines = "\n".join(f"- {i}" for i in competitor_insights)
        parts.append("# Competitor Insights (inspiration only, never imitation)\n" + insight_lines)

    parts.append(_IDEATION_TAIL if task == "ideation" else _SCRIPTING_TAIL)

    return "\n\n".join(parts)
