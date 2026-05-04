# Orchestration — FastAPI Route Map

The project runs as a single FastAPI process. All routes are prefixed `/api`, JSON in/out, no auth (single user, localhost only). Long-running work goes to the in-process asyncio job runner; the frontend polls `GET /api/jobs/{id}` for status and final result.

## Route groups

### `routers/settings.py`
- `GET    /api/settings/status` — booleans for each key + last-4 preview. Never returns secrets.
- `PUT    /api/settings/keys` — upsert any subset of API keys / social URLs into `.env`. Triggers `reload_settings()`.
- `GET    /api/settings/social` — own YouTube channel URL, LinkedIn URL.
- `GET    /api/settings/repurpose-prefs` — `{ linkedin_count, linkedin_length_variants, shorts_count_default, shorts_min_sec, shorts_max_sec, project_fps, whisper_daily_budget_usd }`.
- `PUT    /api/settings/repurpose-prefs` — upsert.

### `routers/pillars.py`
- `GET    /api/pillars`
- `POST   /api/pillars`
- `PUT    /api/pillars/{id}`
- `DELETE /api/pillars/{id}` — soft-delete if referenced by ideas.

### `routers/brand_voice.py`
- `GET    /api/brand-voice` — `{ rules, samples[], extracted, last_extracted_at }`.
- `PUT    /api/brand-voice/rules`
- `POST   /api/brand-voice/samples` — append.
- `DELETE /api/brand-voice/samples/{id}`
- `POST   /api/brand-voice/auto-extract` — `{ video_count }` → returns `job_id`. Background job pulls own channel uploads, transcribes, asks Sonnet to derive rules + representative passages.

### `routers/notion_admin.py`
- `POST   /api/notion/initialize` — idempotently create the 3 child DBs under `notion_parent_page_id`. Persists DB IDs in `settings`.
- `POST   /api/notion/sync` — reconcile statuses (e.g. user flipped Status to "approved" on phone).

### `routers/research.py`
- `POST   /api/research/search` — `{ keyword, pillar_id?, sub_min?: 10000, sub_max?: 500000, force_refresh?: false }`. Cache-aware (24h TTL on `(keyword_normalized, pillar_id)`).
- `GET    /api/research/recent-searches` — last 50 with timestamps and quota cost.
- `POST   /api/research/{video_id}/deep` — kicks off deep-research job. Returns `job_id`.
- `GET    /api/research/{video_id}` — cached deep-research artifact: `{ video, transcript_source, transcript_quality, structure, hot_moments, engagement_stats, top_comments }`. 404 if not yet researched.
- `GET    /api/research/quota/today` — `{ used_units, est_remaining, search_count, deep_count }`.

### `routers/ideas.py`
- `POST   /api/ideas/generate` — `{ pillar_ids, reference_video_ids?, count? }`. Synchronous Haiku call (~5–10s). Returns ideas with `temp_id`s; not yet persisted.
- `POST   /api/ideas/decide` — `{ ideas: [{ temp_id, status: approved|rejected|edited, edited_fields? }] }`. Persists locally + pushes to Notion Ideas DB.
- `GET    /api/ideas` — query by status/pillar.
- `PATCH  /api/ideas/{id}` — edit; mirrors to Notion.

### `routers/scripts.py`
- `GET    /api/scripts/idea-options` — approved ideas (synced from Notion + local).
- `POST   /api/scripts/generate` — `{ idea_id, mode: hook|outline|full, reference_video_ids? }`. **SSE stream** of token deltas. On stream close, server writes the final text to `scripts` and pushes to Notion Approved Scripts DB.
- `GET    /api/scripts/{id}`
- `PATCH  /api/scripts/{id}` — manual edit; mirrors to Notion.
- `GET    /api/scripts` — list with filters.

### `routers/repurpose.py`
- `GET    /api/repurpose/own-videos` — own channel's recent uploads (cached 6h).
- `POST   /api/repurpose/transcribe` — `{ video_url }`. Captions first; Whisper fallback (own-channel only). Returns `job_id`.
- `POST   /api/repurpose/linkedin` — `{ video_id, override_count?, override_lengths? }`. Uses Settings prefs by default. Output to Notion Repurposing DB.
- `POST   /api/repurpose/shorts` — `{ video_id, target_count?, target_min_sec?, target_max_sec? }`. Returns proposed shorts and writes EDL/CSV to `/exports/{video_id}_{slug}.csv`.
- `GET    /api/repurpose/{video_id}` — cached transcript + last-generated outputs.

### `routers/jobs.py`
- `GET    /api/jobs/{job_id}` — `{ id, type, status, progress_pct, progress_msg, result?, error? }`.

## Background job runner

Single-process asyncio runner in `backend/app/jobs/runner.py`, backed by the `jobs` SQLite table.

Job types:
- `deep_research` — captions + comments + Haiku transcript-structure parse + engagement aggregation.
- `voice_extract` — pull own uploads → transcribe → Sonnet derives voice rules + representative passages.
- `transcribe` — captions-first then Whisper fallback for the repurposing tab.
- `shorts_pick` — Haiku scans transcript for high-density 30–90s narrative beats and writes EDL/CSV.

Schema for each row: `id` (uuid), `type`, `status` (queued|running|done|error), `input_json`, `result_json`, `error`, `progress_pct`, `progress_msg`, `created_at`, `started_at`, `finished_at`.

Frontend pattern: `POST` returns `job_id`, then poll `GET /api/jobs/{job_id}` every ~1s until `status` is `done` or `error`.

## Internal contracts

- All `*_json` columns are stringified JSON; services hydrate via Pydantic schemas in `app/schemas/`.
- All YouTube calls go through `services/youtube.py` and are logged in `youtube_quota_log`. `services/quota.py` enforces the daily 9500-unit safety gate.
- All Anthropic calls go through `services/anthropic_client.py` with prompt caching enabled on the composed brand-voice system prompt.
- All Notion writes go through `services/notion_client.py` with a token bucket (≤3 req/s).
- `.env` writes go through `services/env_writer.py` (atomic, comment-preserving) and trigger `config.reload_settings()`.
