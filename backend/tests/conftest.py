# ruff: noqa: E402

import os
from pathlib import Path

TEST_DB = Path(__file__).parent / "test-agentsec.db"
os.environ["AGENTSEC_DATABASE_URL"] = f"sqlite:///{TEST_DB}"
os.environ["AGENTSEC_LLM_REVIEW_ENABLED"] = "false"

import pytest
from app.database import Base, engine
from app.main import app
from fastapi.testclient import TestClient


@pytest.fixture(autouse=True)
def clean_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if TEST_DB.exists():
        TEST_DB.unlink()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client
