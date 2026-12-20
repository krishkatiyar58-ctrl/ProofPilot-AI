"""Comprehensive decision engine, resolver, and minimum evidence tests."""

import pytest

from app.config import Settings
from app.data.sample_cases import SAMPLE_CASES
from app.schemas import (
    AuthoritySignal,
    ContextWarRequest,
    DocumentInput,
    ExtractedCase,
    ExtractedDocument,
    PolicyRule,
    StudentClaim,
)
from app.services.decision_engine import evaluate_case
from app.services.evidence_selector import select_minimum_evidence
from app.services.pipeline import run_analysis, run_context_war
from app.services.resolver import resolve_case

MOCK_SETTINGS = Settings(extraction_mode="mock", gemini_api_key="")


@pytest.mark.parametrize(
    "case_entry",
    SAMPLE_CASES,
    ids=[entry["request"].case_id for entry in SAMPLE_CASES],
)
def test_all_fictional_30_doc_sample_cases(case_entry: dict) -> None:
    req: ContextWarRequest = case_entry["request"]
    expected_decision = case_entry["expected_decision"]

    assert len(req.documents) == 30
    result = run_context_war(req, MOCK_SETTINGS)
    analysis = run_analysis(req, MOCK_SETTINGS)

    # Exact contract checks
    assert set(result.model_dump().keys()) == {"case_id", "decision", "evidence"}
    assert result.case_id == req.case_id
    assert result.decision == expected_decision
    assert 1 <= len(result.evidence) <= 5
    assert len(result.evidence) == len(set(result.evidence))
    valid_ids = {doc.id for doc in req.documents}
    assert set(result.evidence).issubset(valid_ids)

    # Judge endpoint and analyze endpoint must never disagree.
    assert analysis.decision == result.decision
    assert analysis.evidence == result.evidence

    # No duplicate supersession pairs for the same old -> new document relationship.
    sup_pairs = [(s.superseded_doc_id, s.replaced_by_doc_id) for s in analysis.superseded_records]
    assert len(sup_pairs) == len(set(sup_pairs))


def test_sample_eligible_excludes_draft_and_rumor() -> None:
    req = SAMPLE_CASES[0]["request"]
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "eligible"
    # Only final policy (DOC-07), transcript (DOC-18), and placement status (DOC-24)
    assert analysis.evidence == ["DOC-07", "DOC-18", "DOC-24"]
    assert "DOC-03" not in analysis.evidence  # draft excluded
    assert "DOC-12" not in analysis.evidence  # WhatsApp rumor excluded


def test_sample_correction_excludes_replaced_transcript() -> None:
    req = SAMPLE_CASES[1]["request"]
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "ineligible"
    assert analysis.evidence == ["DOC-04", "DOC-19"]
    assert "DOC-11" not in analysis.evidence  # superseded record excluded


def test_sample_multiple_disqualifiers_selects_minimum_pair() -> None:
    req = SAMPLE_CASES[2]["request"]
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "ineligible"
    # Both CGPA (DOC-14) and backlogs (DOC-22) fail, so exact minimum is 2 docs, NOT 3!
    assert len(analysis.evidence) == 2
    assert "DOC-05" in analysis.evidence


def test_sample_conflict_plus_disqualifier_ignores_conflicted_field() -> None:
    req = SAMPLE_CASES[5]["request"]
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "ineligible"
    # Uncontested backlog disqualifier (DOC-04 + DOC-25) proves ineligible.
    assert analysis.evidence == ["DOC-04", "DOC-25"]
    assert "DOC-13" not in analysis.evidence
    assert "DOC-17" not in analysis.evidence


def test_sample_partial_amendment_uses_corrigendum_not_base_policy() -> None:
    req = SAMPLE_CASES[6]["request"]
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "ineligible"
    assert analysis.evidence == ["DOC-08", "DOC-16"]
    assert "DOC-03" not in analysis.evidence

    # Base policy DOC-03 is only partially updated (cgpa), NOT fully superseded.
    docs_by_id = {d.id: d for d in analysis.documents}
    assert docs_by_id["DOC-03"].is_superseded is False
    assert docs_by_id["DOC-03"].is_partially_superseded is True
    # Still-active rules from DOC-03 remain preserved in the criteria breakdown.
    criteria_by_key = {c.criterion_key: c for c in analysis.criteria}
    assert "DOC-03" in criteria_by_key["active_backlogs"].evidence_ids
    assert "DOC-03" in criteria_by_key["attendance_percent"].evidence_ids
    assert "DOC-08" in criteria_by_key["cgpa"].evidence_ids


def test_sample_prompt_injection_never_cited() -> None:
    req = SAMPLE_CASES[7]["request"]
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "ineligible"
    assert analysis.evidence == ["DOC-05", "DOC-14"]
    assert "DOC-21" not in analysis.evidence


def test_official_correction_flips_ineligible_to_eligible() -> None:
    req = ContextWarRequest(
        case_id="CASE-FLIP-UP",
        question="Is Ananya eligible for StarGrid?",
        documents=[
            DocumentInput(
                id="D1",
                text="Training & Placement Office. FINAL Placement Policy for StarGrid. Minimum CGPA: 7.5. No active backlogs.",
            ),
            DocumentInput(
                id="D2",
                text="Controller of Examinations. Official Transcript. Student: Ananya. CGPA: 6.8. Active backlogs: 1.",
            ),
            DocumentInput(
                id="D3",
                text="Controller of Examinations. Official Correction Notice. Corrects D2. Student: Ananya. CGPA: 8.2. Active backlogs: 0.",
            ),
        ],
    )
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "eligible"
    assert analysis.evidence == ["D1", "D3"]
    assert "D2" not in analysis.evidence


def test_missing_policy_returns_insufficient_info_with_valid_evidence_id() -> None:
    req = ContextWarRequest(
        case_id="CASE-NO-POLICY",
        question="Is Kiran eligible for MysteryCorp?",
        documents=[
            DocumentInput(
                id="D1",
                text="Controller of Examinations. Official Transcript. Student: Kiran. CGPA: 8.9. Active backlogs: 0.",
            ),
        ],
    )
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "insufficient_info"
    assert analysis.evidence == ["D1"]
    assert "effective_placement_policy" in analysis.missing_requirements


def test_conflicted_disqualifying_fact_is_not_treated_as_proven() -> None:
    req = ContextWarRequest(
        case_id="CASE-CONF-DISQ",
        question="Is Kabir eligible for ApexSoft?",
        documents=[
            DocumentInput(
                id="D1",
                text="Training & Placement Office. FINAL Placement Policy for ApexSoft. No active backlogs.",
            ),
            DocumentInput(
                id="D2",
                text="Examination Office. Official Backlog Record. 2026-05-10. Student: Kabir. Active backlogs: 0.",
            ),
            DocumentInput(
                id="D3",
                text="Registrar. Official Backlog Record. 2026-05-10. Student: Kabir. Active backlogs: 2.",
            ),
        ],
    )
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "insufficient_info"
    assert analysis.evidence == ["D1", "D2", "D3"]
    assert len(analysis.conflicts) == 1


def test_policy_conflict_returns_insufficient_info_with_policy_pair() -> None:
    docs = [
        DocumentInput(id="P1", text="TPO Final Policy A"),
        DocumentInput(id="P2", text="Registrar Final Policy B"),
        DocumentInput(id="S1", text="Student record"),
    ]
    extracted = ExtractedCase(
        case_id="CASE-POL-CONF",
        question="Is Maya eligible?",
        extraction_mode="mock",
        documents=[
            ExtractedDocument(
                doc_id="P1",
                classification="policy",
                authority=AuthoritySignal(source_role="TPO", is_official=True, is_final=True),
                policy_rules=[PolicyRule(criterion_key="cgpa", label="CGPA", operator="gte", expected_value=7.0, source_doc_id="P1")],
            ),
            ExtractedDocument(
                doc_id="P2",
                classification="policy",
                authority=AuthoritySignal(source_role="Registrar", is_official=True, is_final=True),
                policy_rules=[PolicyRule(criterion_key="cgpa", label="CGPA", operator="gte", expected_value=8.0, source_doc_id="P2")],
            ),
            ExtractedDocument(
                doc_id="S1",
                classification="student_record",
                authority=AuthoritySignal(source_role="Examination Office", is_official=True),
                student_claims=[StudentClaim(criterion_key="cgpa", label="CGPA", value=7.5, source_doc_id="S1")],
            ),
        ],
    )
    resolved = resolve_case(extracted)
    outcome = evaluate_case(resolved)
    evidence = select_minimum_evidence(outcome, resolved, extracted, docs)

    assert outcome.decision == "insufficient_info"
    assert evidence == ["P1", "P2"]


def test_asymmetric_disqualifiers_pick_strictly_smaller_proof_set() -> None:
    docs = [
        DocumentInput(id="P1", text="Policy cgpa"),
        DocumentInput(id="P2", text="Policy extra A"),
        DocumentInput(id="P3", text="Policy extra B"),
        DocumentInput(id="S1", text="Student cgpa"),
        DocumentInput(id="S2", text="Student backlogs"),
    ]
    # Criterion A (custom conflicted/chained) is simulated with 3 evidence docs,
    # Criterion B (backlogs) needs only 2 docs.
    extracted = ExtractedCase(
        case_id="CASE-ASYM",
        question="Is Zoe eligible?",
        extraction_mode="mock",
        documents=[
            ExtractedDocument(
                doc_id="P1",
                classification="policy",
                authority=AuthoritySignal(is_official=True, is_final=True),
                policy_rules=[
                    PolicyRule(criterion_key="active_backlogs", label="Active Backlogs", operator="lte", expected_value=0, source_doc_id="P1"),
                    PolicyRule(criterion_key="gap_years", label="Gap Years", operator="lte", expected_value=0, source_doc_id="P1"),
                ],
            ),
            ExtractedDocument(
                doc_id="S1",
                classification="student_record",
                authority=AuthoritySignal(is_official=True),
                student_claims=[
                    StudentClaim(criterion_key="active_backlogs", label="Active Backlogs", value=1, source_doc_id="S1"),
                    StudentClaim(criterion_key="gap_years", label="Gap Years", value=2, source_doc_id="S1"),
                ],
            ),
        ],
    )
    resolved = resolve_case(extracted)
    outcome = evaluate_case(resolved)
    # Manually inflate gap_years evidence list to verify selector picks the smaller set.
    for c in outcome.failing_criteria:
        if c.criterion_key == "gap_years":
            c.evidence_ids = ["P1", "P2", "P3"]
    evidence = select_minimum_evidence(outcome, resolved, extracted, docs)

    assert outcome.decision == "ineligible"
    assert evidence == ["P1", "S1"]


def test_uncontested_disqualifier_overrides_missing_unrelated_field() -> None:
    req = ContextWarRequest(
        case_id="CASE-DISQ-MISS",
        question="Is Siddharth eligible for QuantumTech?",
        documents=[
            DocumentInput(
                id="D1",
                text="Training & Placement Office. FINAL Placement Policy for QuantumTech. Minimum CGPA: 7.5. No active backlogs. Minimum attendance: 80%.",
            ),
            DocumentInput(
                id="D2",
                text="Controller of Examinations. Official Transcript. Student: Siddharth. CGPA: 6.1.",
            ),
        ],
    )
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "ineligible"
    assert analysis.evidence == ["D1", "D2"]
    assert "active_backlogs" in analysis.missing_requirements
    assert "attendance_percent" in analysis.missing_requirements


def test_circular_supersession_is_flagged_as_conflict() -> None:
    docs = [
        DocumentInput(id="A", text="Record A"),
        DocumentInput(id="B", text="Record B"),
        DocumentInput(id="P", text="Policy P"),
    ]
    extracted = ExtractedCase(
        case_id="CASE-CYCLE",
        question="Is Tara eligible?",
        extraction_mode="mock",
        documents=[
            ExtractedDocument(
                doc_id="P",
                classification="policy",
                authority=AuthoritySignal(is_official=True, is_final=True),
                policy_rules=[PolicyRule(criterion_key="cgpa", label="CGPA", operator="gte", expected_value=7.0, source_doc_id="P")],
            ),
            ExtractedDocument(
                doc_id="A",
                classification="correction",
                authority=AuthoritySignal(is_official=True, is_explicit_correction=True, supersedes_doc_ids=["B"]),
                student_claims=[StudentClaim(criterion_key="cgpa", label="CGPA", value=8.0, source_doc_id="A")],
            ),
            ExtractedDocument(
                doc_id="B",
                classification="correction",
                authority=AuthoritySignal(is_official=True, is_explicit_correction=True, supersedes_doc_ids=["A"]),
                student_claims=[StudentClaim(criterion_key="cgpa", label="CGPA", value=6.0, source_doc_id="B")],
            ),
        ],
    )
    resolved = resolve_case(extracted)
    outcome = evaluate_case(resolved)
    evidence = select_minimum_evidence(outcome, resolved, extracted, docs)

    assert outcome.decision == "insufficient_info"
    assert any("Circular supersession" in note for note in resolved.uncertainty_notes)
    assert set(evidence) == {"A", "B", "P"}


def test_other_student_record_is_ignored() -> None:
    req = ContextWarRequest(
        case_id="CASE-SCOPE-STUDENT",
        question="Is Diya eligible for FinEdge?",
        documents=[
            DocumentInput(
                id="D1",
                text="Training & Placement Office. FINAL Placement Policy for FinEdge. Minimum CGPA: 7.0. No active backlogs.",
            ),
            DocumentInput(
                id="D2",
                text="Controller of Examinations. Official Transcript. Student: Aarav. CGPA: 9.2. Active backlogs: 0.",
            ),
        ],
    )
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "insufficient_info"
    assert analysis.evidence == ["D1"]


def test_ambiguous_date_and_authority_flag_uncertainty() -> None:
    req = ContextWarRequest(
        case_id="CASE-AMBIG",
        question="Is Ishaan eligible for CoreAI?",
        documents=[
            DocumentInput(
                id="D1",
                text="Training & Placement Office. FINAL Placement Policy for CoreAI. 03/04/2026. Minimum CGPA: 7.0.",
            ),
            DocumentInput(
                id="D2",
                text="Student: Ishaan. CGPA: 7.4.",
            ),
        ],
    )
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "eligible"
    assert any("ambiguous date" in n.lower() for n in analysis.uncertainty_notes)
    assert any("authority" in n.lower() for n in analysis.uncertainty_notes)


def test_dynamic_custom_criteria_branch_year_and_placement_status() -> None:
    req = ContextWarRequest(
        case_id="CASE-CUSTOM-FAIL",
        question="Is Rohit eligible for SkyWorks?",
        documents=[
            DocumentInput(
                id="D1",
                text=(
                    "Training & Placement Office. FINAL Placement Policy for SkyWorks. "
                    "Minimum CGPA: 7.0. No active backlogs. Eligible branches: CSE, IT. "
                    "Graduation year: 2026. Unplaced students only."
                ),
            ),
            DocumentInput(
                id="D2",
                text=(
                    "Controller of Examinations. Official Transcript. Student: Rohit. "
                    "CGPA: 8.4. Active backlogs: 0. Branch: Computer Science and Engineering. "
                    "Graduation year: 2026. Placement status: already placed."
                ),
            ),
        ],
    )
    analysis = run_analysis(req, MOCK_SETTINGS)
    assert analysis.decision == "ineligible"
    assert analysis.evidence == ["D1", "D2"]
    statuses = {c.criterion_key: c.status for c in analysis.criteria}
    assert statuses["branch"] == "pass"
    assert statuses["cgpa"] == "pass"
    assert statuses["active_backlogs"] == "pass"
    assert statuses["graduation_year"] == "pass"
    assert statuses["placement_status"] == "fail"


def test_eligible_case_requiring_exactly_5_evidence_ids() -> None:
    req = ContextWarRequest(
        case_id="CASE-EXACT-5-EVIDENCE",
        question="Is Pooja eligible for Meridian Corp?",
        documents=[
            DocumentInput(
                id="DOC-P",
                text=(
                    "Training & Placement Office. FINAL Placement Policy for Meridian Corp. "
                    "Minimum CGPA: 7.5. No active backlogs. Eligible branches: CSE, IT. "
                    "Unplaced students only."
                ),
            ),
            DocumentInput(
                id="DOC-CGPA",
                text="Controller of Examinations. Official Transcript. Student: Pooja. CGPA: 8.2.",
            ),
            DocumentInput(
                id="DOC-BL",
                text="Examination Office. Official Backlog Record. Student: Pooja. Active backlogs: 0.",
            ),
            DocumentInput(
                id="DOC-BR",
                text="Registrar. Official Enrollment Record. Student: Pooja. Branch: CSE.",
            ),
            DocumentInput(
                id="DOC-PL",
                text="Training & Placement Office. Official Placement Status. Student: Pooja. Placement status: unplaced.",
            ),
        ],
    )
    result = run_context_war(req, MOCK_SETTINGS)
    analysis = run_analysis(req, MOCK_SETTINGS)

    assert set(result.model_dump().keys()) == {"case_id", "decision", "evidence"}
    assert result.decision == "eligible"
    assert len(result.evidence) == 5
    assert result.evidence == ["DOC-P", "DOC-CGPA", "DOC-BL", "DOC-BR", "DOC-PL"]
    assert analysis.decision == "eligible"
    assert analysis.evidence == result.evidence


def test_case_requiring_more_than_5_evidence_ids_returns_insufficient_info() -> None:
    from fastapi.testclient import TestClient

    from app.main import app

    req = ContextWarRequest(
        case_id="CASE-OVER-5-EVIDENCE",
        question="Is Aditi eligible for Hyperion Labs?",
        documents=[
            DocumentInput(
                id="DOC-P",
                text=(
                    "Training & Placement Office. FINAL Placement Policy for Hyperion Labs. "
                    "Minimum CGPA: 7.5. No active backlogs. Eligible branches: CSE, IT. "
                    "Graduation year: 2026. Unplaced students only."
                ),
            ),
            DocumentInput(
                id="DOC-CGPA",
                text="Controller of Examinations. Official Transcript. Student: Aditi. CGPA: 8.4.",
            ),
            DocumentInput(
                id="DOC-BL",
                text="Examination Office. Official Backlog Record. Student: Aditi. Active backlogs: 0.",
            ),
            DocumentInput(
                id="DOC-BR",
                text="Registrar. Official Enrollment Record. Student: Aditi. Branch: CSE.",
            ),
            DocumentInput(
                id="DOC-YR",
                text="Dean of Academics. Official Batch Record. Student: Aditi. Graduation year: 2026.",
            ),
            DocumentInput(
                id="DOC-PL",
                text="Training & Placement Office. Official Placement Status. Student: Aditi. Placement status: unplaced.",
            ),
        ],
    )
    result = run_context_war(req, MOCK_SETTINGS)
    analysis = run_analysis(req, MOCK_SETTINGS)

    # 6 distinct proof documents are required, exceeding the 5-ID limit -> must NOT return eligible.
    assert result.decision == "insufficient_info"
    assert 1 <= len(result.evidence) <= 5
    assert len(result.evidence) == len(set(result.evidence))
    assert set(result.evidence).issubset({doc.id for doc in req.documents})
    assert analysis.decision == "insufficient_info"
    assert analysis.evidence == result.evidence
    assert "6 distinct documents" in analysis.explanation
    assert not analysis.explanation.lower().startswith("eligible")
    assert any("exceeding the maximum of 5 evidence IDs" in n for n in analysis.uncertainty_notes)

    # Verify strict judge HTTP API schema is preserved unchanged.
    client = TestClient(app)
    response = client.post("/api/context-war", json=req.model_dump())
    assert response.status_code == 200
    body = response.json()
    assert set(body.keys()) == {"case_id", "decision", "evidence"}
    assert body["case_id"] == "CASE-OVER-5-EVIDENCE"
    assert body["decision"] == "insufficient_info"
    assert 1 <= len(body["evidence"]) <= 5


def test_no_incomplete_eligible_decision_when_criterion_proof_is_blocked() -> None:
    docs = [
        DocumentInput(id="P1", text="Final policy"),
        DocumentInput(id="S1", text="Transcript"),
        DocumentInput(id="S2", text="Unofficial note"),
    ]
    extracted = ExtractedCase(
        case_id="CASE-INCOMPLETE-PROOF",
        question="Is Rhea eligible?",
        extraction_mode="mock",
        documents=[
            ExtractedDocument(
                doc_id="P1",
                classification="policy",
                authority=AuthoritySignal(is_official=True, is_final=True),
                policy_rules=[
                    PolicyRule(criterion_key="cgpa", label="CGPA", operator="gte", expected_value=7.0, source_doc_id="P1"),
                    PolicyRule(criterion_key="active_backlogs", label="Active Backlogs", operator="lte", expected_value=0, source_doc_id="P1"),
                ],
            ),
            ExtractedDocument(
                doc_id="S1",
                classification="student_record",
                authority=AuthoritySignal(is_official=True),
                student_claims=[
                    StudentClaim(criterion_key="cgpa", label="CGPA", value=8.0, source_doc_id="S1"),
                    StudentClaim(criterion_key="active_backlogs", label="Active Backlogs", value=0, source_doc_id="S1"),
                ],
            ),
        ],
    )
    resolved = resolve_case(extracted)
    outcome = evaluate_case(resolved)
    assert outcome.decision == "eligible"

    # Simulate a required proof doc being blocked/excluded after evaluation.
    resolved.fully_superseded_doc_ids.add("S1")
    evidence = select_minimum_evidence(outcome, resolved, extracted, docs)

    assert outcome.decision == "insufficient_info"
    assert "S1" not in evidence
    assert 1 <= len(evidence) <= 5
    assert "cannot prove every required eligibility criterion" in outcome.explanation.lower()
