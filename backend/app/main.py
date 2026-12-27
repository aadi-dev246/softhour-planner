from contextlib import asynccontextmanager
import time

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.router import api_router
from app.core.config import settings
from app.core.exceptions import register_exception_handlers
from app.core.logging import configure_logging, request_id_var, sanitize_request_id
from app.core.rate_limit import is_trusted_proxy, parse_trusted_networks


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Startup / shutdown hooks (DB engine pool cleanup on shutdown)
    yield
    from app.db.session import engine

    engine.dispose()


def create_app() -> FastAPI:
    logger = configure_logging(debug=settings.DEBUG)
    trusted_nets = parse_trusted_networks(settings.TRUSTED_PROXY_IPS)

    app = FastAPI(
        title=settings.APP_NAME,
        version="0.1.0",
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    @app.middleware("http")
    async def request_context_middleware(request: Request, call_next):
        direct_host = request.client.host if request.client else None
        trusted = is_trusted_proxy(direct_host, trusted_nets)
        req_id = sanitize_request_id(request.headers.get("x-request-id"), trusted=trusted)
        token = request_id_var.set(req_id)
        start = time.perf_counter()
        status_code = 500
        exc_type = None
        try:
            response = await call_next(request)
            status_code = response.status_code
            response.headers["X-Request-ID"] = req_id
            return response
        except Exception as exc:
            exc_type = type(exc).__name__
            raise
        finally:
            duration_ms = round((time.perf_counter() - start) * 1000, 2)
            route_obj = request.scope.get("route")
            route_path = getattr(route_obj, "path", request.url.path)
            logger.info(
                "http_request",
                extra={
                    "event": "http_request",
                    "request_id": req_id,
                    "method": request.method,
                    "route": route_path,
                    "status_code": status_code,
                    "duration_ms": duration_ms,
                    "exception_type": exc_type,
                },
            )
            request_id_var.reset(token)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(app)
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    return app


app = create_app()
