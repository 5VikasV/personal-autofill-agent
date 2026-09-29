import json
import logging
import os
import re
from abc import ABC, abstractmethod
from typing import List, Optional, Tuple
import httpx
from app.schemas.semantic import AllowedKeyDescriptor

logger = logging.getLogger("autofill_backend.llm_service")


class BaseLLMProvider(ABC):
    @abstractmethod
    async def match_field(
        self, field_label: str, allowed_keys: List[AllowedKeyDescriptor]
    ) -> Tuple[Optional[str], float]:
        """Matches a field label against allowed profile keys."""
        pass


class MockLLMProvider(BaseLLMProvider):
    UNEXPECTED_MODIFIERS = re.compile(
        r"\b(father|fathers|father's|mother|mothers|mother's|parent|parents|guardian|spouse|emergency|relative|friend)\b",
        re.IGNORECASE,
    )

    async def match_field(
        self, field_label: str, allowed_keys: List[AllowedKeyDescriptor]
    ) -> Tuple[Optional[str], float]:
        norm = field_label.lower().strip()
        valid_keys = {k.key for k in allowed_keys}

        # Entity Safety Check: Reject relative/emergency contact questions
        if self.UNEXPECTED_MODIFIERS.search(norm):
            return None, 0.0

        key: Optional[str] = None
        confidence = 0.95

        if "email" in norm or "mail address" in norm:
            key = "contact.email"
        elif "phone" in norm or "mobile" in norm or "contact number" in norm:
            key = "contact.phone"
        elif "full name" in norm or "name" in norm or "address you" in norm:
            key = "personal.full_name"
        elif "live" in norm or "reside" in norm or "residential location" in norm:
            key = "address.full"
        elif "institution" in norm or "college" in norm or "university" in norm or "studying at" in norm:
            key = "education.college"

        if key and key in valid_keys:
            return key, confidence

        return None, 0.0


class GeminiLLMProvider(BaseLLMProvider):
    UNEXPECTED_MODIFIERS = re.compile(
        r"\b(father|fathers|father's|mother|mothers|mother's|parent|parents|guardian|spouse|emergency|relative|friend)\b",
        re.IGNORECASE,
    )

    def __init__(self, api_key: Optional[str] = None, model_name: Optional[str] = None):
        self.api_key = api_key or os.getenv("GEMINI_API_KEY") or os.getenv("LLM_API_KEY")
        self.model_name = model_name or os.getenv("LLM_MODEL_NAME", "gemini-2.5-flash")
        self.api_url = f"https://generativelanguage.googleapis.com/v1beta/models/{self.model_name}:generateContent"

    async def match_field(
        self, field_label: str, allowed_keys: List[AllowedKeyDescriptor]
    ) -> Tuple[Optional[str], float]:
        if not self.api_key:
            logger.warning("Gemini API key not configured; failing closed.")
            return None, 0.0

        norm_label = field_label.lower().strip()
        valid_keys = {k.key for k in allowed_keys}

        # Entity Safety Check: Reject relative/emergency contact questions before calling API
        if self.UNEXPECTED_MODIFIERS.search(norm_label):
            return None, 0.0

        keys_formatted = "\n".join(
            [f"- {k.key}: {k.description}" for k in allowed_keys]
        )

        prompt = (
            "You are an expert form field classifier for a privacy-first autofill application.\n"
            "Your ONLY task is to map a given form field label to one of the allowed profile keys.\n\n"
            "Rules:\n"
            "1. Output ONLY valid JSON in the format: {\"profileKey\": \"<KEY_OR_NULL>\", \"confidence\": <FLOAT_0.0_TO_1.0>}\n"
            "2. NEVER generate, infer, or output personal user data (names, emails, addresses, phones).\n"
            "3. IF the form field label refers to a third-party relative or emergency contact (e.g. Father's Name, Spouse, Emergency Contact), return {\"profileKey\": null, \"confidence\": 0.0}.\n"
            "4. If no allowed key fits with high confidence, return {\"profileKey\": null, \"confidence\": 0.0}.\n\n"
            f"Form Field Label: \"{field_label}\"\n\n"
            "Allowed Profile Keys:\n"
            f"{keys_formatted}\n"
        )

        payload = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {
                "responseMimeType": "application/json",
                "temperature": 0.1,
            },
        }

        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                response = await client.post(
                    self.api_url,
                    json=payload,
                    headers={
                        "Content-Type": "application/json",
                        "x-goog-api-key": self.api_key,
                    },
                )

                if response.status_code != 200:
                    logger.warning("Gemini API returned status code %d", response.status_code)
                    return None, 0.0

                data = response.json()
                text_content = (
                    data.get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text", "")
                )

                return self._parse_and_validate_response(text_content, valid_keys)

        except Exception as err:
            logger.warning("Gemini HTTP client error occurred (type: %s)", type(err).__name__)
            return None, 0.0

    def _parse_and_validate_response(
        self, text_content: str, valid_keys: set
    ) -> Tuple[Optional[str], float]:
        if not text_content:
            return None, 0.0

        cleaned_text = text_content.strip()
        # Strip surrounding markdown code fence if present
        if cleaned_text.startswith("```"):
            match = re.match(r"^```(?:json)?\s*([\s\S]*?)\s*(?:```)?$", cleaned_text, re.IGNORECASE)
            if match:
                cleaned_text = match.group(1).strip()

        try:
            parsed = json.loads(cleaned_text)
            if not isinstance(parsed, dict):
                return None, 0.0

            profile_key = parsed.get("profileKey")
            confidence = parsed.get("confidence")

            if not isinstance(confidence, (int, float)) or confidence < 0.70 or confidence > 1.0:
                return None, 0.0

            if not profile_key or profile_key not in valid_keys:
                return None, 0.0

            return profile_key, float(confidence)

        except (json.JSONDecodeError, ValueError, TypeError):
            logger.warning("Failed to parse Gemini model JSON output")
            return None, 0.0


class LLMService:
    def __init__(self, provider: Optional[BaseLLMProvider] = None):
        if provider:
            self._provider = provider
        else:
            provider_name = os.getenv("LLM_PROVIDER", "mock").lower()
            if provider_name == "gemini":
                self._provider = GeminiLLMProvider()
            else:
                self._provider = MockLLMProvider()

    async def match_field(
        self, field_label: str, allowed_keys: List[AllowedKeyDescriptor]
    ) -> Tuple[Optional[str], float]:
        return await self._provider.match_field(field_label, allowed_keys)
