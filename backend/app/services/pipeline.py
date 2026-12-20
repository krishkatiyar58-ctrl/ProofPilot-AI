"""End-to-end Context War verification pipeline.

Orchestrates: extract -> ground -> resolve -> decide -> select minimum evidence.
Both the strict judge endpoint (`POST /api/context-war`) and the dashboard
endpoint (`POST /api/context-war/analyze`) call the exact same pipeline so
their decisions and evidence IDs can never diverge.
"""

from app.config import Settings
from app.schemas import (
    AnalyzeResponse,
    ContextWarRequest,
    ContextWarResponse,
    DocumentOverview,
    ExtractedCase,
)
from app.services.decision_engine import evaluate_case
from app.services.evidence_selector import select_minimum_evidence
from app.services.gemini_extractor import extract_with_gemini
from app.services.mock_extractor import extract_with_mock
from app.services.resolver import resolve_case


def _extract_case(request: ContextWarRequest, settings: Settings) -> ExtractedCase:
    mode = settings.active_extraction_mode
    if mode == "gemini":
        return extract_with_gemini(request, settings)
    return extract_with_mock(request)


def _build_document_overviews(
    request: ContextWarRequest,
    extracted: ExtractedCase,
    evidence_set: set[str],
    fully_superseded_set: set[str],
    partially_superseded_set: set[str],
    conflicting_set: set[str],
    unofficial_set: set[str],
) -> list[DocumentOverview]:
    text_by_id = {doc.id: doc.text for doc in request.documents}
    overviews: list[DocumentOverview] = []
    for ext_doc in extracted.documents:
        raw_text = text_by_id.get(ext_doc.doc_id, "")
        preview = raw_text.strip().replace("\n", " ")
        if len(preview) > 160:
            preview = preview[:157] + "..."
        is_fully_superseded = ext_doc.doc_id in fully_superseded_set
        is_partially_superseded = (
            ext_doc.doc_id in partially_superseded_set and not is_fully_superseded
        )
        overviews.append(
            DocumentOverview(
                id=ext_doc.doc_id,
                classification=ext_doc.classification,
                source_role=ext_doc.authority.source_role,
                is_official=ext_doc.authority.is_official,
                is_evidence=ext_doc.doc_id in evidence_set,
                is_superseded=is_fully_superseded,
                is_partially_superseded=is_partially_superseded,
                is_conflicting=ext_doc.doc_id in conflicting_set,
                is_unofficial=ext_doc.doc_id in unofficial_set,
                preview=preview,
            )
        )
    return overviews


def run_analysis(request: ContextWarRequest, settings: Settings) -> AnalyzeResponse:
    """Run the full pipeline and return the rich dashboard payload."""
    extracted = _extract_case(request, settings)
    resolved = resolve_case(extracted)
    outcome = evaluate_case(resolved)
    evidence = select_minimum_evidence(outcome, resolved, extracted, request.documents)

    # Validate strict contract internally before returning anything.
    strict_check = ContextWarResponse(
        case_id=request.case_id,
        decision=outcome.decision,
        evidence=evidence,
    )
    strict_check.validate_against_documents({doc.id for doc in request.documents})

    overviews = _build_document_overviews(
        request=request,
        extracted=extracted,
        evidence_set=set(strict_check.evidence),
        fully_superseded_set=resolved.fully_superseded_doc_ids,
        partially_superseded_set=resolved.partially_superseded_doc_ids,
        conflicting_set=resolved.conflicting_doc_ids,
        unofficial_set=resolved.unofficial_doc_ids,
    )

    return AnalyzeResponse(
        case_id=strict_check.case_id,
        decision=strict_check.decision,
        evidence=strict_check.evidence,
        explanation=outcome.explanation,
        extraction_mode=extracted.extraction_mode,
        effective_policy_ids=resolved.effective_policy_ids,
        criteria=outcome.criteria,
        conflicts=resolved.conflicts,
        missing_requirements=outcome.missing_requirements,
        superseded_records=resolved.superseded_records,
        uncertainty_notes=resolved.uncertainty_notes,
        documents=overviews,
    )


def run_context_war(request: ContextWarRequest, settings: Settings) -> ContextWarResponse:
    """Run the full pipeline and return STRICTLY {case_id, decision, evidence}."""
    analysis = run_analysis(request, settings)
    return ContextWarResponse(
        case_id=analysis.case_id,
        decision=analysis.decision,
        evidence=analysis.evidence,
    )
