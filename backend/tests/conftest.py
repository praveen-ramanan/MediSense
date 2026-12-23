import os

# Set before the app is imported, so tests never touch a developer's .env or database file.
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["GEMINI_API_KEY"] = ""
os.environ["AI_PROVIDER"] = os.environ["AI_API_KEY"] = os.environ["AI_MODEL"] = os.environ["AI_BASE_URL"] = ""
os.environ["ENVIRONMENT"] = "test"

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.api.routes import chat
from app.core import security
from app.core.config import get_settings
from app.db.database import Base, get_db
from app.main import app

PASSWORD = "correct-horse-1"


def pytest_configure(config):
    config.addinivalue_line("markers", "brand_list: needs the optional app/data/india_brands.csv")


def pytest_collection_modifyitems(items):
    """A public copy of the project may leave the Indian brand list out."""
    if get_settings().indian_brands_path.is_file():
        return
    for item in items:
        if item.get_closest_marker("brand_list"):
            item.add_marker(pytest.mark.skip(reason="app/data/india_brands.csv is not in this copy"))


@pytest.fixture(autouse=True)
def fast_and_clean(monkeypatch):
    monkeypatch.setattr(security, "SCRYPT_N", 2**4)  # real cost would add seconds per login
    for limiter in (security.login_limiter, chat.message_limiter, chat.ai_limiter):
        limiter.clear()


@pytest.fixture()
def db_factory():
    # StaticPool forces every connection to reuse the same in-memory database;
    # without it, each new connection gets its own empty one.
    engine = create_engine(
        "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
    )
    factory = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    yield factory
    engine.dispose()


@pytest.fixture()
def new_client(db_factory):
    """Each call returns a separate browser (its own cookies) on the same database."""

    def override_get_db():
        db = db_factory()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    yield lambda: TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture()
def client(new_client):
    return new_client()


class Person:
    """A signed-up user and their browser."""

    def __init__(self, client: TestClient, name: str, plan: str):
        self.http = client
        self.email = f"{name.lower()}@example.com"
        response = client.post(
            "/api/auth/register",
            json={
                "name": name, "email": self.email, "password": PASSWORD,
                "acceptTerms": True, "healthConsent": True,
            },
        )
        assert response.status_code == 201, response.text
        if plan != "free":
            assert client.put("/api/plan", json={"plan": plan}).status_code == 204
        self.profile = self.state()["profiles"][0]["id"]

    def state(self) -> dict:
        response = self.http.get("/api/state")
        assert response.status_code == 200, response.text
        return response.json()

    def add(self, name: str, profile: str | None = None, **extra):
        return self.http.post(
            f"/api/profiles/{profile or self.profile}/medications", json={"rawName": name, **extra}
        )

    def check(self, profile: str | None = None):
        return self.http.post(f"/api/profiles/{profile or self.profile}/checks")

    def report(self, report_id: str) -> dict:
        return self.http.get(f"/api/reports/{report_id}").json()


@pytest.fixture()
def person(new_client):
    return lambda name="Asha", plan="family": Person(new_client(), name, plan)


@pytest.fixture()
def staff(new_client, db_factory):
    """Logs in as a staff member. Staff accounts can't be created through the API."""
    from app.db.models import User

    def make(name: str) -> TestClient:
        with db_factory() as db:
            db.add(
                User(
                    name=name, email=f"{name.lower()}@staff.example", role="admin",
                    password_hash=security.hash_password(PASSWORD),
                )
            )
            db.commit()
        http = new_client()
        response = http.post(
            "/api/auth/login",
            json={"email": f"{name.lower()}@staff.example", "password": PASSWORD, "portal": "admin"},
        )
        assert response.status_code == 200, response.text
        return http

    return make
