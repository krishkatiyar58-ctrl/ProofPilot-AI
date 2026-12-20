"""API contract tests for ProofPilot AI endpoints."""

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.config import Settings
from app.main import app
from app.schemas import ContextWarRequest, ContextWarResponse
from app.services.gemini_extractor import ExtractionError, extract_with_gemini

client = TestClient(app)


def test_health_endpoint_returns_ok() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["service"] == "ProofPilot AI"
    assert body["extraction_mode"] in {"gemini", "mock"}
    assert isinstance(body["gemini_configured"], bool)


def test_samples_endpoint_returns_fictional_cases() -> None:
    response = client.get("/api/samples")
    assert response.status_code == 200
    samples = response.json()
    assert len(samples) >= 8
    assert all("payload" in s and "expected_decision" in s for s in samples)


def test_context_war_returns_strict_judge_schema_only() -> None:
    payload = {
        "case_id": "CASE-STRICT-001",
        "question": "Is Priya Sharma eligible for Acme Corp?",
        "documents": [
            {
                "id": "DOC-1",
                "text": "Training & Placement Office. FINAL Placement Policy for Acme Corp. Minimum CGPA: 7.0. No active backlogs.",
            },
            {
                "id": "DOC-2",
                "text": "Controller of Examinations. Official Transcript. Student: Priya Sharma. CGPA: 8.1. Active backlogs: 0.",
            },
        ],
    }
    response = client.post("/api/context-war", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {"case_id", "decision", "evidence"}
    assert body["case_id"] == "CASE-STRICT-001"
    assert body["decision"] == "eligible"
    assert body["evidence"] == ["DOC-1", "DOC-2"]


def test_analyze_endpoint_returns_rich_dashboard_payload() -> None:
    payload = {
        "case_id": "CASE-UI-001",
        "question": "Is Priya Sharma eligible for Acme Corp?",
        "documents": [
            {
                "id": "DOC-1",
                "text": "Training & Placement Office. FINAL Placement Policy for Acme Corp. Minimum CGPA: 7.0.",
            },
            {
                "id": "DOC-2",
                "text": "Controller of Examinations. Official Transcript. Student: Priya Sharma. CGPA: 8.1.",
            },
        ],
    }
    response = client.post("/api/context-war/analyze", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["case_id"] == "CASE-UI-001"
    assert body["decision"] == "eligible"
    assert body["evidence"] == ["DOC-1", "DOC-2"]
    assert "explanation" in body
    assert "criteria" in body
    assert "conflicts" in body
    assert "documents" in body
    assert len(body["documents"]) == 2


def test_request_rejects_empty_documents() -> None:
    response = client.post(
        "/api/context-war",
        json={"case_id": "CASE-002", "question": "Eligible?", "documents": []},
    )
    assert response.status_code == 422


def test_request_rejects_duplicate_document_ids() -> None:
    response = client.post(
        "/api/context-war",
        json={
            "case_id": "CASE-003",
            "question": "Eligible?",
            "documents": [
                {"id": "DOC-1", "text": "First"},
                {"id": "DOC-1", "text": "Duplicate"},
            ],
        },
    )
    assert response.status_code == 422


def test_request_accepts_any_non_empty_count_not_only_30() -> None:
    req = ContextWarRequest(
        case_id="CASE-FLEX",
        question="Check eligibility",
        documents=[{"id": f"D-{i}", "text": f"Text {i}"} for i in range(1, 4)],
    )
    assert len(req.documents) == 3


def test_strict_judge_response_forbids_extra_fields() -> None:
    with pytest.raises(ValidationError):
        ContextWarResponse(
            case_id="CASE-001",
            decision="eligible",
            evidence=["DOC-1", "DOC-2"],
            explanation="Extra field must fail!",  # type: ignore[call-arg]
        )


def test_strict_judge_response_enforces_evidence_bounds_and_uniqueness() -> None:
    with pytest.raises(ValidationError):
        ContextWarResponse(case_id="C1", decision="eligible", evidence=[])

    with pytest.raises(ValidationError):
        ContextWarResponse(
            case_id="C1",
            decision="eligible",
            evidence=["D1", "D2", "D3", "D4", "D5", "D6"],
        )

    with pytest.raises(ValidationError):
        ContextWarResponse(
            case_id="C1",
            decision="eligible",
            evidence=["D1", "D1"],
        )

    valid = ContextWarResponse(
        case_id="C1",
        decision="eligible",
        evidence=["D1", "D2"],
    )
    assert set(valid.model_dump().keys()) == {"case_id", "decision", "evidence"}
    valid.validate_against_documents({"D1", "D2", "D3"})

    with pytest.raises(ValueError, match="unknown document ID"):
        valid.validate_against_documents({"D1"})


def test_gemini_mode_without_api_key_raises_clear_error() -> None:
    req = ContextWarRequest(
        case_id="CASE-NO-KEY",
        question="Is A eligible?",
        documents=[{"id": "DOC-1", "text": "Official policy: minimum CGPA 7.0."}],
    )
    settings = Settings(gemini_api_key="", extraction_mode="gemini")
    with pytest.raises(ExtractionError, match="GEMINI_API_KEY"):
        extract_with_gemini(req, settings)
