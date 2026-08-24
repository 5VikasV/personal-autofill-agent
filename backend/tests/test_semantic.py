import json
import pytest
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, MagicMock, patch
from app.main import app
from app.routes.semantic import llm_service
from app.services.llm_service import GeminiLLMProvider
from app.schemas.semantic import AllowedKeyDescriptor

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
    payload = {"field_label": "Some question label"}
    response = client.post("/api/match/semantic", json=payload)
    assert response.status_code == 422


def test_ensuring_profile_values_are_never_accepted():
    payload = {
        "field_label": "What email address should we use?",
        "allowed_keys": [
            {
                "key": "contact.email",
                "description": "Contact email address",
                "category": "contact",
            }
        ],
        "profile_values": {"contact.email": "vikas@example.com"},
    }

    response = client.post("/api/match/semantic", json=payload)
    assert response.status_code == 422


def test_unknown_profile_key_fails_closed():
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
    with patch.object(
        llm_service, "match_field", new_callable=AsyncMock
    ) as mock_match:
        mock_match.return_value = ("contact.email", 0.40)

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


# --- GeminiLLMProvider Unit & Integration Tests (Using Mocked HTTP Responses) ---

@pytest.mark.asyncio
async def test_gemini_provider_valid_response():
    provider = GeminiLLMProvider(api_key="test_key_123")

    mock_gemini_response = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": json.dumps({"profileKey": "contact.email", "confidence": 0.96})}
                    ]
                }
            }
        ]
    }

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = mock_gemini_response

    mock_post = AsyncMock(return_value=mock_response)

    allowed_keys = [
        AllowedKeyDescriptor(key="contact.email", description="Email", category="contact")
    ]

    with patch("httpx.AsyncClient.post", mock_post):
        key, conf = await provider.match_field("Best email to reach you", allowed_keys)
        assert key == "contact.email"
        assert conf == 0.96


@pytest.mark.asyncio
async def test_gemini_provider_unknown_key_rejected():
    provider = GeminiLLMProvider(api_key="test_key_123")

    mock_gemini_response = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": json.dumps({"profileKey": "hacked.fake_key", "confidence": 0.99})}
                    ]
                }
            }
        ]
    }

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = mock_gemini_response

    mock_post = AsyncMock(return_value=mock_response)

    allowed_keys = [
        AllowedKeyDescriptor(key="contact.email", description="Email", category="contact")
    ]

    with patch("httpx.AsyncClient.post", mock_post):
        key, conf = await provider.match_field("Best email to reach you", allowed_keys)
        assert key is None
        assert conf == 0.0


@pytest.mark.asyncio
async def test_gemini_provider_malformed_json_fails_closed():
    provider = GeminiLLMProvider(api_key="test_key_123")

    mock_gemini_response = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": "NOT_VALID_JSON_STRING"}
                    ]
                }
            }
        ]
    }

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = mock_gemini_response

    mock_post = AsyncMock(return_value=mock_response)

    allowed_keys = [
        AllowedKeyDescriptor(key="contact.email", description="Email", category="contact")
    ]

    with patch("httpx.AsyncClient.post", mock_post):
        key, conf = await provider.match_field("Best email to reach you", allowed_keys)
        assert key is None
        assert conf == 0.0


@pytest.mark.asyncio
async def test_gemini_provider_entity_confusion_precheck_blocks_api_call():
    provider = GeminiLLMProvider(api_key="test_key_123")

    mock_post = AsyncMock()
    allowed_keys = [
        AllowedKeyDescriptor(key="contact.phone", description="Phone", category="contact")
    ]

    with patch("httpx.AsyncClient.post", mock_post):
        key, conf = await provider.match_field("Emergency contact's phone number", allowed_keys)
        assert key is None
        assert conf == 0.0
        # HTTP call should NOT be made for entity-confusion labels
        mock_post.assert_not_called()


@pytest.mark.asyncio
async def test_gemini_provider_missing_api_key_fails_closed():
    provider = GeminiLLMProvider(api_key="")
    allowed_keys = [
        AllowedKeyDescriptor(key="contact.email", description="Email", category="contact")
    ]
    key, conf = await provider.match_field("What is your email?", allowed_keys)
    assert key is None
    assert conf == 0.0
