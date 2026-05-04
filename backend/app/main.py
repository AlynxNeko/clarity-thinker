from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models as _models  # noqa: F401 — registers all SQLModel table classes


@asynccontextmanager
async def lifespan(_app: FastAPI):
    from app.db import create_db
    create_db()
    yield


app = FastAPI(title="Clarity Thinker Dashboard", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from app.routers import settings, pillars, brand_voice, jobs, notion_admin, research, ideas, scripts  # noqa: E402

app.include_router(settings.router, prefix="/api")
app.include_router(pillars.router, prefix="/api")
app.include_router(brand_voice.router, prefix="/api")
app.include_router(jobs.router, prefix="/api")
app.include_router(notion_admin.router, prefix="/api")
app.include_router(research.router, prefix="/api")
app.include_router(ideas.router, prefix="/api")
app.include_router(scripts.router, prefix="/api")


@app.get("/api/health")
def health():
    return {"status": "ok"}
