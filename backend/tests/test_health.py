from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_endpoint_structure():
    response = client.get("/api/v1/health")
    assert response.status_code in (200, 503)
    payload = response.json()
    assert "status" in payload
    assert "database" in payload
