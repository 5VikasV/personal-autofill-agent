import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, patch
from app.main import app
from app.routes.semantic import llm_service

client = TestClient(app)


def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_valid_semantic_request():
    payload = {
        "field_label": "What email address should we use to contact you?",
        "allowed_keys": [
            {
                "key": "contact.email",
                "description": "Primary contact email address",
                "category": "contact",
            },
            {
                "key": "personal.full_name",
                "description": "Full legal name",
                "category": "personal",
            },
        ],
    }

    response = client.post("/api/match/semantic", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["profileKey"] == "contact.email"
    assert data["confidence"] >= 0.70


def test_invalid_request_missing_required_fields():
    # Missing allowed_keys
    payload = {"field_label": "Some question label"}
    response = client.post("/api/match/semantic", json=payload)
    assert response.status_code == 422


def test_ensuring_profile_values_are_never_accepted():
    # Passing extraneous profile value field (e.g. user_email or profile_values)
    payload = {
        "field_label": "What email address should we use?",
        "allowed_keys": [
            {
                "key": "contact.email",
                "description": "Contact email address",
                "category": "contact",
            }
        ],
        "profile_values": {"contact.email": "vikas@example.com"},  # Forbidden extra field!
    }

    response = client.post("/api/match/semantic", json=payload)
    assert response.status_code == 422


def test_unknown_profile_key_fails_closed():
    # Mock service returning a key NOT in allowed_keys
    with patch.object(
        llm_service, "match_field", new_callable=AsyncMock
    ) as mock_match:
        mock_match.return_value = ("unknown.unregistered.key", 0.95)

        payload = {
            "field_label": "Arbitrary question label",
            "allowed_keys": [
                {
                    "key": "contact.email",
                    "description": "Contact email address",
                    "category": "contact",
                }
            ],
        }

        response = client.post("/api/match/semantic", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert data["profileKey"] is None
        assert data["confidence"] == 0.0


def test_invalid_confidence_fails_closed():
    # Mock service returning low or out-of-bounds confidence
    with patch.object(
        llm_service, "match_field", new_callable=AsyncMock
    ) as mock_match:
        mock_match.return_value = ("contact.email", 0.40)  # Below 0.70 threshold

        payload = {
            "field_label": "What is your email?",
            "allowed_keys": [
                {
                    "key": "contact.email",
                    "description": "Contact email address",
                    "category": "contact",
                }
            ],
        }

        response = client.post("/api/match/semantic", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert data["profileKey"] is None
        assert data["confidence"] == 0.0


def test_provider_failure_fails_closed_gracefully():
    # Mock service throwing unexpected Exception
    with patch.object(
        llm_service, "match_field", new_callable=AsyncMock
    ) as mock_match:
        mock_match.side_effect = Exception("Remote LLM connection timeout")

        payload = {
            "field_label": "What is your contact email?",
            "allowed_keys": [
                {
                    "key": "contact.email",
                    "description": "Contact email address",
                    "category": "contact",
                }
            ],
        }

        response = client.post("/api/match/semantic", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert data["profileKey"] is None
        assert data["confidence"] == 0.0
