"""Integration tests for FastAPI app startup, health, profiles, and error contracts."""

from app.core.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


def _make_test_client() -> TestClient:
    settings = Settings(
        environment="test",
        llm_provider=None,
        llm_model=None,
        llm_api_key=None,
    )
    app = create_app(settings)
    return TestClient(app)


def test_backend_starts_without_llm_key_and_health_succeeds() -> None:
    with _make_test_client() as client:
        resp = client.get("/api/v1/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["app_name"] == "BriefReady API"
        assert data["app_version"] == "0.1.0"
        assert "llm_api_key" not in data
        assert "X-Request-ID" in resp.headers
        assert resp.headers["X-Content-Type-Options"] == "nosniff"


def test_profiles_endpoint_returns_eight_validated_profiles() -> None:
    with _make_test_client() as client:
        resp = client.get("/api/v1/profiles")
        assert resp.status_code == 200
        data = resp.json()
        assert "profiles" in data
        assert len(data["profiles"]) == 8
        assert any(
            p["profile_id"] == "general" and p["is_fallback"] is True for p in data["profiles"]
        )


def test_error_response_follows_documented_structure() -> None:
    with _make_test_client() as client:
        resp = client.get("/api/v1/nonexistent")
        assert resp.status_code == 404
        body = resp.json()
        assert "error" in body
        assert body["error"]["code"] == "HTTP_404"
        assert isinstance(body["error"]["message"], str)
        assert isinstance(body["error"]["request_id"], str)
        assert body["error"]["retryable"] is False


def test_oversized_request_rejected_with_standard_error() -> None:
    with _make_test_client() as client:
        resp = client.post(
            "/api/v1/health",
            headers={"Content-Length": "999999"},
        )
        assert resp.status_code == 413
        body = resp.json()
        assert body["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_oversized_body_without_content_length_rejected() -> None:
    settings = Settings(
        environment="test",
        max_request_body_bytes=1024,
        llm_provider=None,
        llm_model=None,
        llm_api_key=None,
    )
    with TestClient(create_app(settings)) as client:
        resp = client.post("/api/v1/health", content=b"x" * 2048)
        assert resp.status_code == 413
        assert resp.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_production_rejects_wildcard_cors() -> None:
    import pytest
    from pydantic import ValidationError

    with pytest.raises(ValidationError, match="Wildcard"):
        Settings(environment="production", allowed_origins="*")
