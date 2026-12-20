"""FastAPI entrypoint for ProofPilot AI."""

from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.data.sample_cases import get_sample_case_summaries
from app.schemas import (
    AnalyzeResponse,
    ContextWarRequest,
    ContextWarResponse,
    HealthResponse,
)
from app.services import ExtractionError, run_analysis, run_context_war


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "Placement eligibility verification platform for the "
            "Klymb Vibe Code Hackathon (Problem 1: Context War)."
        ),
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.get(
        "/api/health",
        response_model=HealthResponse,
        tags=["system"],
        summary="Health check",
    )
    async def health_check() -> HealthResponse:
        current = get_settings()
        return HealthResponse(
            status="ok",
            service=current.app_name,
            version=current.app_version,
            environment=current.environment,
            extraction_mode=current.active_extraction_mode,
            gemini_configured=bool(current.gemini_api_key.strip()),
        )

    @application.get(
        "/api/samples",
        tags=["dashboard-api"],
        summary="List fictional Context War sample cases",
    )
    async def list_samples() -> list[dict]:
        """Return built-in fictional sample cases for demo and testing."""
        return get_sample_case_summaries()

    @application.post(
        "/api/context-war",
        response_model=ContextWarResponse,
        response_model_exclude_none=True,
        tags=["judge-api"],
        summary="Official Context War judge endpoint",
    )
    async def verify_context_war(payload: ContextWarRequest) -> ContextWarResponse:
        """Return strictly {case_id, decision, evidence} for the judges."""
        try:
            return run_context_war(payload, get_settings())
        except ExtractionError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

    @application.post(
        "/api/context-war/analyze",
        response_model=AnalyzeResponse,
        tags=["dashboard-api"],
        summary="Detailed analysis endpoint for the ProofPilot AI dashboard",
    )
    async def analyze_context_war(payload: ContextWarRequest) -> AnalyzeResponse:
        """Return rich explanation, criteria table, conflicts, and document statuses."""
        try:
            return run_analysis(payload, get_settings())
        except ExtractionError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(exc),
            ) from exc
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            ) from exc

    return application


app = create_app()
