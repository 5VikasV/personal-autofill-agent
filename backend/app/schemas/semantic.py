from typing import List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


class AllowedKeyDescriptor(BaseModel):
    model_config = ConfigDict(extra="forbid")

    key: str
    description: str
    category: str


class SemanticMatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    field_label: str = Field(..., min_length=1, description="Natural language question/label of form field")
    allowed_keys: List[AllowedKeyDescriptor] = Field(..., min_length=1, description="List of allowed semantic profile key descriptors")

    @field_validator("field_label")
    @classmethod
    def clean_label(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("field_label cannot be whitespace only")
        return cleaned


class SemanticMatchResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    profileKey: Optional[str] = Field(default=None, alias="profileKey")
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
