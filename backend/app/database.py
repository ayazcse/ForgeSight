"""Database configuration for local SQLite and managed PostgreSQL deployments."""
import os
from threading import Lock
from pathlib import Path
from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

_raw_url = os.getenv("DATABASE_URL", "sqlite:///./forgesight.db").strip()
if _raw_url.startswith("postgres://"):
    _raw_url = "postgresql+psycopg://" + _raw_url[len("postgres://"):]
elif _raw_url.startswith("postgresql://"):
    _raw_url = "postgresql+psycopg://" + _raw_url[len("postgresql://"):]

IS_SQLITE = _raw_url.startswith("sqlite:")
_engine_kwargs: dict = {"pool_pre_ping": True}
if IS_SQLITE:
    _engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    _engine_kwargs.update({"pool_recycle": 300, "pool_size": 5, "max_overflow": 5})

engine = create_engine(_raw_url, **_engine_kwargs)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    initialize_database()
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


_initialized = False
_init_lock = Lock()


def initialize_database() -> None:
    """Create missing tables for a fresh pilot install.

    Existing production schemas should be changed through reviewed migrations;
    create_all intentionally does not alter existing columns or constraints.
    """
    global _initialized
    if _initialized:
        return
    with _init_lock:
        if _initialized:
            return
        from . import models  # noqa: F401
        from alembic import command
        from alembic.config import Config
        alembic_config = Config(str(Path(__file__).resolve().parents[1] / "alembic.ini"))
        command.upgrade(alembic_config, "head")
        _initialized = True


def database_status() -> dict:
    from sqlalchemy import text

    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return {
            "connected": True,
            "dialect": engine.dialect.name,
            "durable": not IS_SQLITE,
            "note": (
                "Managed database connection is active."
                if not IS_SQLITE
                else "SQLite is active for local/demo use; Render filesystem storage is not a durable production database."
            ),
        }
    except Exception:
        return {
            "connected": False,
            "dialect": engine.dialect.name,
            "durable": False,
            "note": "Database connection failed.",
        }
