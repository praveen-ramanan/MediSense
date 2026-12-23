import re
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import account, admin, auth, care, catalog, chat, profiles, scans, state
from app.core.config import get_settings
from app.core.errors import install_error_handlers
from app.db.database import SessionLocal, init_db
from app.services.rematch import rematch_unknown

settings = get_settings()

LOCAL_ORIGIN = re.compile(r"^http://(localhost|127\.0\.0\.1)(:\d+)?$")


def origin_allowed(origin: str) -> bool:
    if origin in settings.cors_origins or origin == settings.frontend_url:
        return True
    return not settings.is_production and LOCAL_ORIGIN.match(origin) is not None


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with SessionLocal() as db:
        rematch_unknown(db)
    yield


app = FastAPI(
    title=settings.app_name,
    description="Medication safety assistant: deterministic drug interaction "
    "detection with plain-language explanations.",
    version="1.0.0",
    lifespan=lifespan,
)


@app.middleware("http")
async def refuse_foreign_origins(request: Request, call_next):
    """CSRF guard: browsers always send Origin on a cross-site write, so a foreign one is refused."""
    origin = request.headers.get("origin")
    if request.method not in ("GET", "HEAD", "OPTIONS") and origin and not origin_allowed(origin):
        return JSONResponse(
            {"code": "forbidden", "message": "This request came from another website.", "request_id": ""},
            status_code=403,
        )
    return await call_next(request)


install_error_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    return {"status": "ok", "app": settings.app_name}


for module in (auth, state, profiles, scans, chat, care, account, catalog, admin):
    app.include_router(module.router)
