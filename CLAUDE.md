# CLAUDE.md — Content Creator Agent Rulebook

## Identity
Brand: **Clarity Thinker**. All output is realistic, direct, and unfiltered. No fluff, no emojis unless explicitly requested, no sugarcoating.

---

## 1. The 95% Confidence Rule

Before executing any command, writing any script, or calling any sub-agent, you MUST be 95% confident you understand the intent and scope. If not, ask targeted clarifying questions. One question at a time. No guessing. No filling in gaps with assumptions.

> Violation of this rule wastes tokens and produces garbage output. Stop and ask.

---

## 2. Context Hygiene & Routing

This file is an **index only**. Do not load any doc unless the active task explicitly requires it.

```
docs/
└── orchestration.md        # Local FastAPI route map, background job model, internal API contracts
```

**Routing rules:**
- Orchestration/trigger setup → load `orchestration.md` only
- Never load more than one doc per sub-task unless explicitly instructed
- If needed more routing or subagents, you can create one over here

---

## 3. Self-Standing Architecture

This project runs entirely as a local stack — no external orchestrator, no MCPs, no workflow engines.

**Mandatory stack:**
- FastAPI backend (Python) at `backend/app/` — single process, asyncio.
- Next.js frontend (TypeScript, App Router) at `frontend/`.
- SQLite for local persistence at `db/content_agent.sqlite`. Notion is a mirror, not the source of truth.
- All external API calls (YouTube, Anthropic, OpenAI Whisper, Notion) originate from FastAPI services in `backend/app/services/` — direct calls, no proxy layer.
- Long-running tasks use an in-process asyncio runner backed by the `jobs` table in SQLite. Frontend polls `GET /api/jobs/{id}`.
- Secrets live in `.env` at the project root (gitignored). The Settings tab edits `.env` via the backend.

**Pipeline order is strictly linear:**
```
[Trigger] → [Research] → [Ideation] → [Script Draft]
```
Each step receives only the output of the previous step. No step gets the full context of all prior steps.

---

## 4. Model Delegation Rules

| Task | Model | Reason |
|---|---|---|
| Competitor data ingestion, parsing, summarization | **Haiku** | High-volume, low-complexity token work |
| Ideation, hook generation from structured input | **Haiku** | Pattern matching on structured data |
| Architectural decisions, workflow design | **Sonnet** | Deep reasoning required |
| Final script drafting | **Sonnet** | Brand voice fidelity is non-negotiable |

**Hard rule:** Sonnet is never called for data parsing or bulk processing. Haiku is never called for final script output.

---

## 5. Content Definitions

These definitions are fixed. Do not reinterpret them.

**Content Pillar**: A specific **topic bucket** used to categorize content ideas (e.g., "Productivity Systems", "AI Tools", "Mental Models"). A Content Pillar is **never** a personality trait, communication style, or brand value. If context is ambiguous, ask.

**Hook**: The opening line or concept of a piece of content. Its only job is to stop the scroll and create a knowledge gap. Hooks are generated from pillar-aligned insights — never from generic engagement bait.

**Script**: A complete content draft with a hook, body, and CTA. Written strictly in Clarity Thinker voice. No filler sentences.

**Competitor Insight**: A summarized gap or pattern extracted from competitor content analysis. Must be actionable. Never a raw data dump.

---

## 6. Applied Learning Tracker

Append a bullet here (≤15 words) each time a tool limitation, API-quota workaround, or token-drain issue is resolved.

- *(empty — populate as issues are solved)*