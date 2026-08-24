import os
import re
from abc import ABC, abstractmethod
from typing import List, Optional, Tuple
from app.schemas.semantic import AllowedKeyDescriptor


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


class LLMService:
    def __init__(self, provider: Optional[BaseLLMProvider] = None):
        if provider:
            self._provider = provider
        else:
            provider_name = os.getenv("LLM_PROVIDER", "mock").lower()
            if provider_name == "mock":
                self._provider = MockLLMProvider()
            else:
                # Default fallback to mock provider until production provider is configured
                self._provider = MockLLMProvider()

    async def match_field(
        self, field_label: str, allowed_keys: List[AllowedKeyDescriptor]
    ) -> Tuple[Optional[str], float]:
        return await self._provider.match_field(field_label, allowed_keys)
