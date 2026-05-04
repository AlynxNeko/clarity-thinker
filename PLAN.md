# Clarity Thinker Dashboard — Implementation Plan

## Context

Single-user dashboard to run the end-to-end content workflow: research competitors on YouTube, generate hook-led ideas in your brand voice, draft scripts from approved ideas, and repurpose your own videos into LinkedIn posts and short-form timestamp stacks. The project at this directory is greenfield — only `CLAUDE.md` and four placeholder doc files exist. This plan greenfields the whole thing.

**Fully self-standing — no n8n, no external orchestrator, no MCPs. Local FastAPI backend + Next.js frontend only.**

**Key decisions:**
- Stack: **Next.js (App Router, TS) frontend + FastAPI (Python) backend**, SQLite for local persistence, Notion as a mirror for ideas/scripts/repurposing.
- Dashboard backend calls APIs directly: YouTube Data API v3, Anthropic, OpenAI Whisper, Notion.
- Secrets: `.env` in project root, gitignored. Settings tab edits via backend.
- Models per CLAUDE.md §4: **Haiku 4.5** (`claude-haiku-4-5-20251001`) for parsing/ideation/bulk; **Sonnet 4.6** (`claude-sonnet-4-6`) for scripts and brand-voice extraction.
- Competitor "watch retention" replaced with three proxies: Claude-analyzed transcript structure + comments-mined hot moments + creator engagement signals (YouTube API does not expose retention for non-owned channels).
- Whisper restricted to user's own channel only (ToS + cost). Competitors use captions only; if missing, gracefully degrade.

---

## M0 — CLAUDE.md and docs/orchestration.md updates (do this first)

Before any code, rewrite the rulebook to match the new architecture.

**`CLAUDE.md` changes:**
- §2 Context Hygiene & Routing: change `orchestration.md` description from `Trigger map, n8n webhook endpoints, CLI call patterns` to `Local FastAPI route map, background job model, internal API contracts`.
- §3 rename from "Orchestration over MCPs" to **"Self-Standing Architecture"**. Replace mandatory-stack bullets with:
  - Project runs entirely from a local FastAPI backend (Python) + Next.js frontend.
  - No n8n. No MCPs. No external workflow engines.
  - All API calls (YouTube, Anthropic, Notion, OpenAI Whisper) originate from FastAPI services in `backend/app/services/`.
  - Long-running tasks use an in-process asyncio runner backed by the `jobs` table in SQLite.
  - Keep the existing "Pipeline order is strictly linear" diagram — still applies, just inside one process.
- §6 Applied Learning Tracker: change "n8n workaround" to "API-quota workaround".

**`docs/orchestration.md` rewrite:** drop the n8n webhook stub. Replace with FastAPI route groups (settings, pillars, brand_voice, notion_admin, research, ideas, scripts, repurpose, jobs) and a short note on the asyncio job runner.

---

## Repo Layout

```
content-agent/
├── CLAUDE.md                          # rewritten in M0
├── PLAN.md                            # this file
├── README.md
├── .env.example
├── .env                               # gitignored
├── .gitignore                         # .env, db/, exports/, __pycache__, .next, node_modules
├── docs/
│   ├── ideation_logic.md
│   ├── script_templates.md
│   ├── competitor_pipeline.md
│   └── orchestration.md               # rewritten in M0
├── backend/
│   ├── pyproject.toml                 # fastapi, uvicorn, httpx, anthropic,
│   │                                  # google-api-python-client,
│   │                                  # youtube-transcript-api, yt-dlp, openai,
│   │                                  # notion-client, sqlmodel, aiosqlite,
│   │                                  # pydantic-settings, tenacity, python-dotenv
│   └── app/
│       ├── main.py                    # FastAPI + CORS (allow http://localhost:3000)
│       ├── config.py                  # pydantic-settings; reload_settings() helper
│       ├── db.py                      # SQLite (WAL mode); create_all on boot
│       ├── models.py                  # SQLModel ORM
│       ├── deps.py                    # session + API client factories (lazy Settings)
│       ├── schemas/                   # request/response Pydantic
│       ├── routers/
│       │   ├── settings.py
│       │   ├── pillars.py
│       │   ├── brand_voice.py
│       │   ├── notion_admin.py
│       │   ├── research.py
│       │   ├── ideas.py
│       │   ├── scripts.py
│       │   ├── repurpose.py
│       │   └── jobs.py
│       ├── services/
│       │   ├── env_writer.py          # atomic .env writer, comment-preserving
│       │   ├── youtube.py             # search/channels/videos/commentThreads (batched)
│       │   ├── transcript.py          # youtube-transcript-api wrapper
│       │   ├── whisper.py             # yt-dlp + OpenAI Whisper (own channel only)
│       │   ├── anthropic_client.py    # Haiku/Sonnet, streaming, prompt caching
│       │   ├── notion_client.py       # 3-DB CRUD, idempotent init, token bucket
│       │   ├── brand_voice_builder.py # composes system prompt
│       │   ├── voice_extractor.py     # auto-derive voice from own channel
│       │   ├── research_pipeline.py   # deep-research background job
│       │   ├── ideation.py            # Haiku ideation
│       │   ├── script_gen.py          # Sonnet streaming
│       │   ├── repurpose_linkedin.py
│       │   ├── repurpose_shorts.py
│       │   ├── edl_writer.py          # CSV/EDL exports for Premiere/Resolve/CapCut
│       │   └── quota.py               # YouTube quota log + cache TTLs + daily gate
│       ├── jobs/
│       │   ├── runner.py              # asyncio task runner backed by jobs table
│       │   └── types.py
│       └── utils/
│           ├── timecode.py
│           └── text.py
├── frontend/
│   ├── package.json                   # next, tailwind, shadcn/ui, react-query, zod
│   └── app/
│       ├── layout.tsx                 # left-rail nav (Tabs 0–4)
│       ├── settings/page.tsx
│       ├── research/page.tsx
│       ├── research/[videoId]/page.tsx
│       ├── ideas/page.tsx
│       ├── scripts/page.tsx
│       ├── scripts/[ideaId]/page.tsx
│       └── repurpose/page.tsx
│   └── components/
├── db/content_agent.sqlite            # gitignored, WAL mode
└── exports/                           # EDL/CSV outputs (gitignored)
```

---

## Tabs

### Tab 0 — Profile / Settings
- API keys: YouTube, Anthropic, OpenAI (Whisper), Notion. Masked display, last-4 preview only.
- Notion parent page ID + "Initialize Notion DBs" button → idempotently creates 3 child DBs.
- Social links: own YouTube channel URL, LinkedIn URL.
- **Brand voice** (all three layered):
  - Free-form rules textarea (highest authority).
  - Manual sample uploads/paste (3–10 examples, used as few-shot).
  - "Auto-extract from my YouTube channel" — pulls last N uploads, transcribes (captions or Whisper), Sonnet derives rules + representative passages.
- Repurposing prefs: configurable LinkedIn `count + length variants`; default shorts `count`, `min_sec`, `max_sec`, project FPS for frame-accurate EDLs; daily Whisper budget cap (default $5).
- Pillars manager (CRUD, soft-delete).

### Tab 1 — Research Similar Content
- Input: keyword + pillar dropdown.
- Backend: `search.list` (q=keyword, type=video, maxResults=50) → batched `channels.list` (filter subs 10k–500k) → batched `videos.list`. Cost ~103 quota units per fresh search.
- Returns ranked video table; rows have a "Deep research" button.
- Deep research is a background job:
  - Captions via `youtube-transcript-api` (0 quota).
  - Top ~100 comments via `commentThreads.list` (1 unit) → cluster timestamps for hot moments.
  - Haiku parses transcript structure: hook (0–15s), pivots, payoff, CTA.
  - Aggregate creator-level engagement: avg views, like ratio, comment ratio, video-vs-avg multiplier.
- Result page: hook structure + hot moments + engagement stats + top comments. If captions missing → hide structure, keep the rest, label "Transcript unavailable".

### Tab 2 — Generate Ideas
- Input: pillar(s) + optionally one or more deep-researched videos as inspiration.
- Haiku generates ~10 ideas: each = title + 2–3 hook variants + 1–2 sentence angle. Brand voice prompt injected.
- UI: idea cards with Approve / Reject / Edit. On save, all decisions persisted locally and approved+rejected pushed to Notion Ideas DB.

### Tab 3 — Generate Script
- Pick an approved idea. Mode = `hook` / `outline` / `full`.
- Sonnet streams output via SSE. On stream completion, write to local `scripts` table + Notion Approved Scripts DB.
- Edit-in-place textarea; PATCH mirrors back to Notion.

### Tab 4 — Repurpose My Videos
- Auto-fetched list of own channel uploads (cached 6h) + manual URL input.
- Transcribe: captions first; if missing/poor, Whisper (with confirmation if cost > $0.50; daily budget cap from Settings).
- Two generate buttons:
  - **LinkedIn posts** — Sonnet, per Settings prefs, in brand voice. Output to Notion Repurposing DB.
  - **Short-form stacks** — Haiku scans transcript for high-density 30–90s narrative beats. Each short = list of `[start, end]` segments + concatenated transcript + 1-line angle. Generates EDL/CSV in `/exports/` (frame-rounded for the configured FPS).

---

## SQLite Schema (canonical store)

- `settings` (k/v): `notion_*_db_id`, `youtube_channel_id`, `repurpose_prefs_json`.
- `pillars` (id, name, description, is_archived).
- `brand_voice_rules` (singleton, rules_md).
- `brand_voice_samples` (id, title, body, source: manual_paste|upload|auto_extracted, source_video_id?).
- `brand_voice_extracted` (singleton, derived_rules_md, representative_passages_json, source_video_ids_json, model_used, extracted_at).
- `search_cache` (keyword_normalized, pillar_id, result_json, quota_units, searched_at).
- `videos` (video_id PK, channel_id, title, description, thumbnail_url, published_at, duration, view/like/comment counts, fetched_at).
- `channels` (channel_id PK, title, subscriber_count, video_count, uploads_playlist_id, fetched_at).
- `research_cache` (video_id PK, transcript_text, transcript_source, transcript_quality, structure_json, hot_moments_json, engagement_stats_json, top_comments_json, researched_at).
- `youtube_quota_log` (endpoint, units, context, called_at) — used by daily gate.
- `ideas` (id, pillar_id, title, hook_variants_json, angle, reference_video_ids_json, status, notion_page_id, generated_with_model, timestamps).
- `scripts` (id, idea_id, mode, body_md, notion_page_id, generated_with_model, reference_video_ids_json, timestamps).
- `repurposing_outputs` (id, source_video_id, output_type, payload_json, edl_path?, notion_page_id, created_at).
- `jobs` (id uuid, type, status, input_json, result_json, error, progress_pct, progress_msg, timestamps).

Conventions: WAL mode; soft-delete via `is_archived`; API keys never in SQLite (only `.env`); `*_json` columns hydrated via Pydantic in services.

## Notion Schema (mirror only)

- **Clarity Thinker — Ideas**: Title, Pillar (select), Status (approved/rejected/draft/edited), Hooks, Angle, Reference Videos, Generated With, Local ID.
- **Clarity Thinker — Approved Scripts**: Title, Idea, Mode, Pillar, Status (draft/final/published), Body (chunked to ≤2000-char blocks), Generated With, Local ID.
- **Clarity Thinker — Repurposing**: Title, Source Video URL, Output Type (linkedin_post/short_stack), Length Variant, Body, Segments, EDL Path, Status, Local ID.

Idempotent init: list parent's children, create only missing canonical-named DBs, persist resulting IDs in `settings`.

## Brand-Voice Prompt Composition

`brand_voice_builder.compose(task)` returns one system prompt with:
1. **Hard rules** (`brand_voice_rules.rules_md`) — non-negotiable.
2. **Derived rules** (`brand_voice_extracted.derived_rules_md`) — soft guidance.
3. **Voice samples** (manual prioritized over auto-extracted; cap at ~3000 tokens; drop auto first).
4. **Anti-patterns**: no emojis, no filler ("simply", "just", "literally"), no engagement bait, no hedge words.
5. **Task tail**:
   - `IDEATION_TAIL`: strict JSON `{ideas:[{title,hooks[],angle}]}`.
   - `SCRIPTING_TAIL`: hook (≤15s) / body (3–5 pivots: claim+proof+transition) / payoff / single-line CTA.

Use Anthropic prompt caching on this system prompt — biggest cost lever.

---

## YouTube Quota Strategy

- Search: ~103 units/fresh; 24h cache on `(keyword_normalized, pillar_id)`. `force_refresh` bypass.
- Channels TTL 7d; videos TTL 24h.
- Deep research = ~1 unit + (optional Whisper for own only).
- **Daily gate**: refuse with HTTP 429 if projected total > 9500 (safety margin).
- All channels/videos fetches batched up to 50 IDs.
- Subscriber filter is client-side after `channels.list`.

## Background Jobs

Single-process asyncio runner backed by `jobs` table. Frontend polls `GET /api/jobs/{id}` for `deep_research`, `voice_extract`, `transcribe`, `shorts_pick`. Sufficient for one user — no Redis/Celery, no n8n.

---

## Build Order

| Milestone | Status | Scope | End-state verification |
|---|---|---|---|
| **M0** | DONE | Update `CLAUDE.md` §2/§3/§6 to remove n8n; rewrite `docs/orchestration.md` as FastAPI route map; copy this plan to `PLAN.md` | `grep -ri 'n8n' CLAUDE.md docs/` returns nothing; PLAN.md exists |
| **M1** | DONE | Skeleton + Settings + DB + `.env` writer + pillars + brand-voice rules/samples (manual only) | Enter dummy keys → `.env` written atomically → `/api/settings/status` reflects truth after `reload_settings()` |
| **M2** | DONE | Notion client + initialize 3 DBs + sync stub | Click "Initialize Notion DBs" against real parent page → 3 DBs appear with correct schemas |
| **M3** | DONE | Tab 1 search-only (no deep research yet) + quota logging + cache | Search "second brain" → ~30 results in 10–500k range; second search returns from cache, 0 units |
| **M4** | DONE | Deep-research pipeline + jobs runner + Haiku transcript-structure parsing + comment hot-moments | Pick a captioned video → job completes → structure + hot moments + engagement render. Captionless → graceful "Transcript unavailable" state |
| **M5** | DONE | Tab 2 ideation + brand-voice builder + Notion ideas push | Generate 10 ideas → approve 3 / reject 2 → 5 entries in Notion Ideas DB |
| **M6** | DONE | Tab 3 script gen (Sonnet streaming, SSE) + Notion scripts push + edit-in-place | Generate "full" script → tokens stream → save edit → Notion mirrors |
| **M7** | pending | Brand-voice auto-extract from own channel | Run on 5 own videos → `brand_voice_extracted` populated → next outputs visibly shift toward your voice |
| **M8** | pending | Tab 4 repurposing: Whisper fallback + LinkedIn (configurable) + shorts writer | Own video → captions → 3 LinkedIn posts in Notion → 5 short stacks; |
| **M9** | pending | Polish: quota dashboard widget, job history viewer, Notion sync reconciliation, retry/backoff, token-bucket on Notion | Flip an idea status in Notion → run sync → local mirrors update; mock Notion 429 → bucket queues, no UI errors |

Build M0 → M1 first — every later milestone depends on Settings/DB.

---

## Critical Files (highest design risk)

- `backend/app/services/env_writer.py` — atomic write, comment-preserving, must trigger `reload_settings()`. pydantic-settings caches at import time; instantiate `Settings()` lazily inside `deps.py` rather than module-level.
- `backend/app/services/brand_voice_builder.py` — single composer used by ideation + scripting + LinkedIn repurposing. Prompt-caching anchor.
- `backend/app/services/youtube.py` + `quota.py` — every quota slip lands here. Batch hard, log every call.
- `backend/app/services/research_pipeline.py` — orchestrates captions → comments → Haiku structure → engagement aggregation. Must degrade gracefully when transcripts are missing.
- `backend/app/services/notion_client.py` — idempotent DB init, token bucket for rate limit, 2000-char block chunking for long script bodies.
- `backend/app/services/edl_writer.py` — frame rounding at user-configured FPS. Whisper word timestamps are ~100ms accurate; round to nearest frame to avoid half-frame offsets.
- `backend/app/models.py` — SQLModel ORM.

No existing code to reuse — project is greenfield.

---

## Risks & Edge Cases

- **Whisper cost**: $0.006/min. Auto-extract on 10 own videos ≈ $1.20. Per-day Whisper budget cap (default $5) in Settings; confirmation dialog if a single call > $0.50.
- **YouTube ToS**: yt-dlp/Whisper restricted to user's own channel only. Competitors fall back to captions or "transcript unavailable" — never Whisper.
- **Captions missing**: realistic ~20–40% rate. Deep research must render usefully without transcript (comments + engagement still valuable).
- **Notion limits**: ~3 req/s. Token bucket. Long scripts chunked into multiple block children (Notion's 2000-char-per-block limit).
- **`.env` reload**: lazy `Settings()` instantiation; don't cache at module-level.
- **LinkedIn auto-post**: out of scope. Output-only with a copy button per post.
- **Anthropic streaming + Notion write race**: persist Notion only on stream completion. Mid-stream disconnect → save with `status="draft_partial"`.
- **SQLite + asyncio**: use `aiosqlite` or run sync SQLAlchemy in threadpool; WAL mode at boot.
- **Pillar deletion**: soft-delete only — hard delete would orphan ideas and break Notion sync.
- **Model IDs**: pin in `config.py` (`claude-haiku-4-5-20251001`, `claude-sonnet-4-6`); keep alias fallback.

---

## Verification Plan

End-to-end manual tests, post-M9.

**M0 sanity**: `grep -ri 'n8n'` returns nothing in `CLAUDE.md` or `docs/`. `PLAN.md` exists in project root.

**Settings**: empty `.env` → fill keys via UI → `/api/research/quota/today` returns `{used:0,...}`. Test Anthropic key with a 10-token Haiku ping. Click "Initialize Notion DBs" → 3 DBs appear in Notion. Add pillar "Mental Models" → persists. Paste 3 voice samples → `/api/brand-voice` returns them. Click "Auto-extract" with N=5 → job completes → `brand_voice_extracted` populated.

**Research**: search "second brain" + pillar "Mental Models" → ~25–35 results in 10k–500k subs band. Quota dashboard reads ~103. Re-search → instant, `from_cache: true`, 0 units. Deep-research a captioned video → structure + hot moments + engagement render. Captionless video → "Transcript unavailable" state, comments + engagement still show.

**Ideation**: pick 2 deep-researched videos + "Mental Models" → 10 cards, no banned filler/emojis. Approve 3 / reject 2 / edit 1 → 5 entries in Notion Ideas DB; edited reflects edit.

**Scripts**: pick approved idea, mode=full → tokens stream, ~600–900 words, structured. Edit + save → Notion mirrors. Re-test mode=hook, mode=outline.

**Repurpose**: own video URL → captions transcribe with timestamps. Generate LinkedIn (3 × short/medium/long) → 3 entries in Notion Repurposing DB. Generate 4 short stacks → CSV at `/exports/{video_id}_short_1.csv` → import into Resolve → in/outs frame-aligned. Captionless own video → Whisper fallback fires cost dialog → completes with word-level timestamps.

**Cross-cutting**: restart backend → data persists. Quota gate refuses cleanly when projected > 9500. Mock 50 rapid Notion creates → token bucket holds. Flip idea Status in Notion → `/api/notion/sync` mirrors.
