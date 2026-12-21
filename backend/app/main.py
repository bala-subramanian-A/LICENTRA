from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.assessments import router as assessments_router
from app.api.assistant import router as assistant_router
from app.api.businesses import router as businesses_router
from app.api.documents import router as documents_router
from app.api.reports import router as reports_router
from app.api.voice import router as voice_router
from app.core.auth import AuthContext, get_auth_context
from app.core.config import settings

app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(businesses_router)
app.include_router(assessments_router)
app.include_router(documents_router)
app.include_router(reports_router)
app.include_router(assistant_router)
app.include_router(voice_router)


@app.get("/")
def read_root() -> dict[str, str]:
    return {
        "name": settings.app_name,
        "version": settings.app_version,
        "status": "running",
    }


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "healthy"}


@app.get("/api/v1/auth/me")
def get_me(auth: AuthContext = Depends(get_auth_context)) -> dict:
    return {
        "user_id": auth.user_id,
        "email": auth.email,
        "authenticated": True,
    }