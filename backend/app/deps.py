from typing import Generator
from sqlmodel import Session
from app.db import engine
from app.config import Settings


def get_db() -> Generator[Session, None, None]:
    with Session(engine) as session:
        yield session


def get_cfg() -> Settings:
    from app.config import get_settings
    return get_settings()
