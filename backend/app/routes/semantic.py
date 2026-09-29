import logging
from fastapi import APIRouter, HTTPException, status
from app.schemas.semantic import SemanticMatchRequest, SemanticMatchResponse
from app.services.llm_service import LLMService

logger = logging.getLogger("autofill_backend.semantic")
router = APIRouter(prefix="/api/match", tags=["matching"])
llm_service = LLMService()


@router.post("/semantic", response_model=SemanticMatchResponse)
async def match_semantic(payload: SemanticMatchRequest) -> SemanticMatchResponse:
    """
    Semantic Field Matching Gateway Endpoint.
    Receives form field label and allowed profile key descriptors.
    Returns matched profileKey and confidence score.
    NEVER accepts or returns personal user profile values.
    """
    valid_allowed_keys = {item.key for item in payload.allowed_keys}

    try:
        profile_key, confidence = await llm_service.match_field(
            payload.field_label, payload.allowed_keys
        )

        # Validate confidence bounds [0.0, 1.0]
        if not isinstance(confidence, (int, float)) or confidence < 0.70 or confidence > 1.0:
            return SemanticMatchResponse(profileKey=None, confidence=0.0)

        # Validate profile_key existence in allowed_keys
        if not profile_key or profile_key not in valid_allowed_keys:
            return SemanticMatchResponse(profileKey=None, confidence=0.0)

        return SemanticMatchResponse(profileKey=profile_key, confidence=confidence)

    except Exception as err:
        logger.warning("LLM Service exception during matching (type: %s)", type(err).__name__)
        # Fail closed safely
        return SemanticMatchResponse(profileKey=None, confidence=0.0)
