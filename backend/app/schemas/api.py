"""Request and response schemas for the ProofPilot AI API.

Keep the official judge endpoint (`POST /api/context-war`) strictly separated
from the richer dashboard endpoint (`POST /api/context-war/analyze`).
"""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

DecisionType = Literal["eligible", "ineligible", "insufficient_info"]
CriterionStatus = Literal["pass", "fail", "conflict", "missing"]


class DocumentInput(BaseModel):
    """A single document supplied in a Context War case."""

    id: str = Field(..., description="Unique identifier for the document.")
    text: str = Field(..., description="Full text content of the document.")

    @field_validator("id")
    @classmethod
    def validate_id_not_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Document id must not be blank.")
        return cleaned


class ContextWarRequest(BaseModel):
    """Input payload for POST /api/context-war and POST /api/context-war/analyze.

    Accepts any non-empty list of documents (hackathon cases typically have 30).
    """

    case_id: str = Field(..., description="Unique case identifier.")
    question: str = Field(..., description="Eligibility question to verify.")
    documents: list[DocumentInput] = Field(
        ...,
        min_length=1,
        description="Non-empty list of case documents.",
    )

    @field_validator("case_id", "question")
    @classmethod
    def validate_non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field must not be blank.")
        return cleaned

    @model_validator(mode="after")
    def validate_unique_document_ids(self) -> "ContextWarRequest":
        seen: set[str] = set()
        duplicates: list[str] = []
        for doc in self.documents:
            if doc.id in seen:
                duplicates.append(doc.id)
            seen.add(doc.id)
        if duplicates:
            dup_list = ", ".join(sorted(set(duplicates)))
            raise ValueError(f"Duplicate document IDs are not allowed: {dup_list}")
        return self


class ContextWarResponse(BaseModel):
    """STRICT judge output contract for POST /api/context-war.

    No extra fields are permitted on this response.
    """

    model_config = ConfigDict(extra="forbid")

    case_id: str
    decision: DecisionType
    evidence: list[str] = Field(
        ...,
        min_length=1,
        max_length=5,
        description="One to five distinct valid document IDs.",
    )

    @field_validator("case_id")
    @classmethod
    def validate_case_id_not_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("case_id must not be blank.")
        return cleaned

    @field_validator("evidence")
    @classmethod
    def validate_evidence_distinct_and_bounded(cls, values: list[str]) -> list[str]:
        cleaned: list[str] = []
        seen: set[str] = set()
        for item in values:
            doc_id = item.strip()
            if not doc_id:
                raise ValueError("Evidence document IDs must not be blank.")
            if doc_id in seen:
                raise ValueError(f"Duplicate evidence document ID: {doc_id}")
            seen.add(doc_id)
            cleaned.append(doc_id)
        if not (1 <= len(cleaned) <= 5):
            raise ValueError("Evidence must contain between 1 and 5 distinct document IDs.")
        return cleaned

    def validate_against_documents(self, valid_doc_ids: set[str]) -> None:
        """Ensure every evidence ID exists in the submitted case documents."""
        invalid = [doc_id for doc_id in self.evidence if doc_id not in valid_doc_ids]
        if invalid:
            raise ValueError(
                f"Evidence references unknown document ID(s): {', '.join(invalid)}"
            )


class CriterionEvaluation(BaseModel):
    """Evaluation result for a single policy criterion."""

    criterion_key: str
    label: str
    required_rule: str
    resolved_value: str | None = None
    status: CriterionStatus
    evidence_ids: list[str] = Field(default_factory=list)
    notes: str = ""


class ConflictRecord(BaseModel):
    """An unresolved equal-authority or ambiguous-authority conflict."""

    scope: Literal["policy", "student_record", "authority"]
    field_key: str
    description: str
    document_ids: list[str] = Field(default_factory=list)
    uncertainty_note: str | None = None


class SupersededRecord(BaseModel):
    """Tracks a draft or earlier document replaced by a final/correction record."""

    superseded_doc_id: str
    replaced_by_doc_id: str
    reason: str


class DocumentOverview(BaseModel):
    """Per-document classification and status summary for the dashboard UI."""

    id: str
    classification: str
    source_role: str | None = None
    is_official: bool | None = None
    is_evidence: bool = False
    is_superseded: bool = False
    is_partially_superseded: bool = False
    is_conflicting: bool = False
    is_unofficial: bool = False
    preview: str = ""


class AnalyzeResponse(BaseModel):
    """Richer response schema for the ProofPilot AI dashboard (separate endpoint)."""

    case_id: str
    decision: DecisionType
    evidence: list[str] = Field(..., min_length=1, max_length=5)
    explanation: str
    extraction_mode: Literal["gemini", "mock"]
    effective_policy_ids: list[str] = Field(default_factory=list)
    criteria: list[CriterionEvaluation] = Field(default_factory=list)
    conflicts: list[ConflictRecord] = Field(default_factory=list)
    missing_requirements: list[str] = Field(default_factory=list)
    superseded_records: list[SupersededRecord] = Field(default_factory=list)
    uncertainty_notes: list[str] = Field(default_factory=list)
    documents: list[DocumentOverview] = Field(default_factory=list)


class HealthResponse(BaseModel):
    """Response schema for GET /api/health."""

    status: Literal["ok"] = "ok"
    service: str
    version: str
    environment: str
    extraction_mode: Literal["gemini", "mock"]
    gemini_configured: bool
