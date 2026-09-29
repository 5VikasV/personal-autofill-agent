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


@pytest.mark.asyncio
async def test_gemini_provider_uses_header_auth_and_hides_key_from_url():
    secret_key = "secret_gemini_api_key_999"
    provider = GeminiLLMProvider(api_key=secret_key)

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"text": json.dumps({"profileKey": "contact.email", "confidence": 0.95})}
                    ]
                }
            }
        ]
    }

    mock_post = AsyncMock(return_value=mock_response)

    allowed_keys = [
        AllowedKeyDescriptor(key="contact.email", description="Email", category="contact")
    ]

    with patch("httpx.AsyncClient.post", mock_post):
        key, conf = await provider.match_field("What email address should we use?", allowed_keys)
        assert key == "contact.email"
        assert conf == 0.95

        # Verify call arguments
        call_args = mock_post.call_args
        target_url = call_args[0][0] if call_args[0] else call_args[1].get("url", "")
        headers = call_args[1].get("headers", {})

        # URL MUST NOT contain secret API key or key query param
        assert secret_key not in target_url
        assert "key=" not in target_url

        # API key MUST be passed via x-goog-api-key header
        assert headers.get("x-goog-api-key") == secret_key


@pytest.mark.asyncio
async def test_gemini_provider_markdown_wrapped_json_parsing():
    provider = GeminiLLMProvider(api_key="test_key_123")

    markdown_json = "```json\n{\"profileKey\": \"contact.email\", \"confidence\": 0.92}\n```"

    mock_response = MagicMock()
    mock_response.status_code = 200
    mock_response.json.return_value = {
        "candidates": [
            {
                "content": {
                    "parts": [{"text": markdown_json}]
                }
            }
        ]
    }

    mock_post = AsyncMock(return_value=mock_response)

    allowed_keys = [
        AllowedKeyDescriptor(key="contact.email", description="Email", category="contact")
    ]

    with patch("httpx.AsyncClient.post", mock_post):
        key, conf = await provider.match_field("Contact email address", allowed_keys)
        assert key == "contact.email"
        assert conf == 0.92


@pytest.mark.asyncio
async def test_gemini_provider_error_does_not_log_response_text(caplog):
    provider = GeminiLLMProvider(api_key="test_key_123")

    mock_response = MagicMock()
    mock_response.status_code = 500
    mock_response.text = "SENSITIVE_LEAKED_RESPONSE_TEXT_CONTAINING_PROMPT"

    mock_post = AsyncMock(return_value=mock_response)

    allowed_keys = [
        AllowedKeyDescriptor(key="contact.email", description="Email", category="contact")
    ]

    with patch("httpx.AsyncClient.post", mock_post):
        with caplog.at_level("WARNING"):
            key, conf = await provider.match_field("Sensitive prompt text", allowed_keys)
            assert key is None
            assert conf == 0.0

            # Verify response.text was NOT logged
            log_messages = [record.message for record in caplog.records]
            assert any("Gemini API returned status code 500" in msg for msg in log_messages)
            assert not any("SENSITIVE_LEAKED_RESPONSE_TEXT" in msg for msg in log_messages)


def test_cors_configuration_disallows_credentials_with_wildcard():
    # Verify CORS middleware is configured safely with allow_credentials=False for wildcard origin
    from fastapi.middleware.cors import CORSMiddleware
    cors_middlewares = [m for m in app.user_middleware if m.cls == CORSMiddleware]
    assert len(cors_middlewares) == 1
    assert cors_middlewares[0].kwargs.get("allow_credentials") is False

    # Also verify via preflight HTTP OPTIONS request that allow-credentials header is not set to true
    res = client.options(
        "/api/match/semantic",
        headers={
            "Origin": "chrome-extension://testextensionid",
            "Access-Control-Request-Method": "POST",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-credentials") != "true"

