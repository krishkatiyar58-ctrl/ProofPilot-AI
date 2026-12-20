"""Internal structured-fact schemas produced by AI/mock extraction.

These schemas intentionally avoid a rigid hardcoded authority ranking.
Authority and supersession decisions must be grounded in explicit clues
and document relationships found inside the records themselves.
"""

from typing import Any, Literal

from pydantic import BaseModel, Field

DocumentType = Literal[
    "policy",
    "policy_amendment",
    "student_record",
    "correction",
    "unofficial_message",
    "irrelevant",
    "unknown",
]

RuleOperator = Literal[
    "gte",
    "lte",
    "eq",
    "neq",
    "in",
    "not_in",
    "bool_is",
    "custom",
]


class AuthoritySignal(BaseModel):
    """Explicit authority and version clues extracted from a single document."""

    source_role: str | None = Field(
        default=None,
        description="Role or office explicitly stated in the document (e.g., TPO, Registrar, Peer).",
    )
    is_official: bool | None = Field(
        default=None,
        description="True if explicitly official, False if clearly unofficial/rumor, None if unclear.",
    )
    is_draft: bool = False
    is_final: bool = False
    is_explicit_correction: bool = False
    supersedes_doc_ids: list[str] = Field(
        default_factory=list,
        description="Explicit document IDs superseded or corrected by this document.",
    )
    supersedes_description: str | None = Field(
        default=None,
        description="Plain-text note if the document supersedes an earlier draft/record without naming its ID.",
    )
    authority_evidence_quote: str | None = None
    uncertainty_note: str | None = None


class PolicyRule(BaseModel):
    """A single eligibility requirement extracted from a policy or amendment.

    Supports CGPA, active_backlogs, branch, graduation_year, placement_status,
    and any additional criteria declared in the effective placement policy.
    """

    criterion_key: str = Field(
        ...,
        description="Normalized snake_case key (e.g., cgpa, active_backlogs, branch, attendance_percent).",
    )
    label: str = Field(..., description="Human-readable criterion name.")
    operator: RuleOperator
    expected_value: Any
    description: str = ""
    source_doc_id: str
    quote: str | None = None
    is_partial_amendment: bool = False


class StudentClaim(BaseModel):
    """A factual claim about a student extracted from a document."""

    criterion_key: str = Field(
        ...,
        description="Normalized snake_case key matching policy criteria when possible.",
    )
    label: str = Field(..., description="Human-readable field name.")
    student_name: str | None = None
    value: Any
    source_doc_id: str
    quote: str | None = None
    verified_in_text: bool = False


class ExtractedDocument(BaseModel):
    """Structured extraction output for a single case document."""

    doc_id: str
    classification: DocumentType = "unknown"
    target_student: str | None = None
    target_drive: str | None = None
    effective_date: str | None = Field(
        default=None,
        description="Normalized ISO date (YYYY-MM-DD) only when unambiguous.",
    )
    raw_date_text: str | None = None
    authority: AuthoritySignal = Field(default_factory=AuthoritySignal)
    policy_rules: list[PolicyRule] = Field(default_factory=list)
    student_claims: list[StudentClaim] = Field(default_factory=list)
    summary: str = ""
    notes: list[str] = Field(default_factory=list)


class ExtractedCase(BaseModel):
    """All extracted facts for a single Context War case."""

    case_id: str
    question: str
    target_student: str | None = None
    target_drive: str | None = None
    extraction_mode: Literal["gemini", "mock"]
    documents: list[ExtractedDocument] = Field(default_factory=list)
    uncertainty_notes: list[str] = Field(default_factory=list)
