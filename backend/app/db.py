from pathlib import Path
from sqlmodel import SQLModel, create_engine, Session
from sqlalchemy import event

PROJECT_ROOT = Path(__file__).parent.parent.parent
DB_PATH = PROJECT_ROOT / "db" / "content_agent.sqlite"
DB_PATH.parent.mkdir(parents=True, exist_ok=True)

engine = create_engine(
    f"sqlite:///{DB_PATH}",
    connect_args={"check_same_thread": False},
)


@event.listens_for(engine, "connect")
def _set_pragmas(dbapi_connection, _connection_record):
    dbapi_connection.execute("PRAGMA journal_mode=WAL")
    dbapi_connection.execute("PRAGMA foreign_keys=ON")


def create_db() -> None:
    import app.models as _  # noqa: F401 — registers all table classes
    SQLModel.metadata.create_all(engine)


def get_session():
    with Session(engine) as session:
        yield session
