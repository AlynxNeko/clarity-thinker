# Clarity Thinker Dashboard

Local single-user dashboard for the end-to-end content workflow.

## Stack

- **Backend**: FastAPI + Python 3.12, managed by uv, running on port 8000
- **Frontend**: Next.js 15 (App Router, TypeScript), Tailwind, running on port 3000
- **Database**: SQLite at `db/content_agent.sqlite` (created on first boot)
- **Secrets**: `.env` at project root (gitignored, editable from Settings tab)

## Quick start

```bash
# Terminal 1 — backend
cd backend
uv sync
uv run uvicorn app.main:app --reload --port 8000

# Terminal 2 — frontend
cd frontend
npm install
npm run dev
```

Open http://localhost:3000. Start at **Settings** to enter API keys.

## First run checklist

1. Copy `.env.example` to `.env` (or just fill in keys via the Settings tab — it writes `.env` for you)
2. Enter YouTube, Anthropic, OpenAI, and Notion API keys in Settings → API Keys
3. Add your content pillars in Settings → Pillars
4. Click "Initialize Notion DBs" (requires Notion token + parent page ID) — creates 3 databases under your parent page
5. Enter your brand voice rules and/or paste sample scripts in Settings → Brand Voice

## Milestones

| Done | Milestone | Description |
|---|---|---|
| ✓ | M0 | Config files, CLAUDE.md updated |
| ✓ | M1 | Settings tab, DB schema, backend skeleton |
| | M2 | Notion client + 3-DB initialization |
| | M3 | YouTube research (search + ranked results) |
| | M4 | Deep research (transcript structure, hot moments, engagement) |
| | M5 | Idea generation + Notion sync |
| | M6 | Script generation (Sonnet streaming) |
| | M7 | Brand voice auto-extraction from own channel |
| | M8 | Repurposing (LinkedIn posts + short-form EDL stacks) |
| | M9 | Quota dashboard, Notion sync reconciliation, polish |
