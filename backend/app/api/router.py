"""Top-level API router."""

from fastapi import APIRouter

from app.api.v1 import analyze, health, profiles, revalidate

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(profiles.router)
api_router.include_router(analyze.router)
api_router.include_router(revalidate.router)
