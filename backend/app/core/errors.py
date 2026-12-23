"""One error shape for the whole API: {"code", "message", "request_id"}."""

import logging
import uuid

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("medisense")

DEFAULT_CODES = {
    400: "bad_request",
    401: "not_logged_in",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    413: "too_large",
    422: "invalid_input",
    429: "too_many_requests",
    503: "unavailable",
}


class AppError(Exception):
    def __init__(self, status: int, message: str, code: str | None = None):
        super().__init__(message)
        self.status = status
        self.message = message
        self.code = code or DEFAULT_CODES.get(status, "error")


def _body(request: Request, status: int, message: str, code: str | None = None) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={
            "code": code or DEFAULT_CODES.get(status, "error"),
            "message": message,
            "request_id": getattr(request.state, "request_id", ""),
        },
    )


def _readable(error: dict) -> str:
    path = [str(p) for p in error.get("loc", ()) if p not in ("body", "query", "path")]
    message = str(error.get("msg", "Invalid value")).removeprefix("Value error, ")
    return f"{path[-1]}: {message}" if path else message


def install_error_handlers(app: FastAPI) -> None:
    @app.middleware("http")
    async def add_request_id(request: Request, call_next):
        request.state.request_id = uuid.uuid4().hex[:12]
        try:
            response = await call_next(request)
        except Exception:
            # Log the details, never send them to the browser.
            logger.exception("Unhandled error, request_id=%s", request.state.request_id)
            return _body(request, 500, "Something went wrong on our side. Please try again.", "server_error")
        response.headers["X-Request-ID"] = request.state.request_id
        return response

    @app.exception_handler(AppError)
    async def on_app_error(request: Request, exc: AppError):
        return _body(request, exc.status, exc.message, exc.code)

    @app.exception_handler(StarletteHTTPException)
    async def on_http_error(request: Request, exc: StarletteHTTPException):
        return _body(request, exc.status_code, str(exc.detail))

    @app.exception_handler(RequestValidationError)
    async def on_validation_error(request: Request, exc: RequestValidationError):
        return _body(request, 422, " · ".join(_readable(e) for e in exc.errors()))
