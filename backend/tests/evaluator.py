"""Automated Context War hackathon-rubric scoring evaluator.

Official scoring formula:
- Decision points = 40 if correct, otherwise 0.
- Evidence points = 120 * matching_IDs / (submitted_count + expected_count).
  Uses the best matching accepted minimal evidence set.
- Invalid responses receive 0 total points.
"""

from dataclasses import dataclass
from typing import Any

VALID_DECISIONS = {"eligible", "ineligible", "insufficient_info"}


@dataclass
class CaseScore:
    case_id: str
    valid: bool
    invalid_reason: str | None
    expected_decision: str
    submitted_decision: str | None
    decision_points: float
    evidence_points: float
    total_score: float
    submitted_evidence: list[str]
    best_expected_evidence: list[str]
    matching_count: int


def validate_submission(
    response_body: Any,
    expected_case_id: str,
    valid_doc_ids: set[str],
) -> tuple[bool, str | None]:
    """Strictly validate a POST /api/context-war JSON response body."""
    if not isinstance(response_body, dict):
        return False, "Response is not a JSON object."

    if set(response_body.keys()) != {"case_id", "decision", "evidence"}:
        return (
            False,
            f"Response keys must be strictly {{case_id, decision, evidence}}, got {sorted(response_body.keys())}.",
        )

    if response_body["case_id"] != expected_case_id:
        return (
            False,
            f"case_id mismatch: expected {expected_case_id!r}, got {response_body['case_id']!r}.",
        )

    decision = response_body["decision"]
    if not isinstance(decision, str) or decision not in VALID_DECISIONS:
        return False, f"Invalid decision value: {decision!r}."

    evidence = response_body["evidence"]
    if not isinstance(evidence, list):
        return False, "evidence must be a JSON array."

    if len(evidence) == 0:
        return False, "evidence must contain at least 1 document ID."

    if len(evidence) > 5:
        return False, f"evidence exceeds max 5 IDs (got {len(evidence)})."

    if any(not isinstance(item, str) or not item.strip() for item in evidence):
        return False, "evidence contains non-string or blank ID."

    if len(set(evidence)) != len(evidence):
        return False, f"evidence contains duplicate IDs: {evidence}."

    unknown = [doc_id for doc_id in evidence if doc_id not in valid_doc_ids]
    if unknown:
        return False, f"evidence references unknown document ID(s): {unknown}."

    return True, None


def score_submission(
    response_body: Any,
    expected_case_id: str,
    expected_decision: str,
    accepted_evidence_sets: list[list[str]],
    valid_doc_ids: set[str],
) -> CaseScore:
    """Score a submission using the official Context War rubric formula."""
    is_valid, reason = validate_submission(response_body, expected_case_id, valid_doc_ids)
    if not is_valid:
        return CaseScore(
            case_id=expected_case_id,
            valid=False,
            invalid_reason=reason,
            expected_decision=expected_decision,
            submitted_decision=response_body.get("decision") if isinstance(response_body, dict) else None,
            decision_points=0.0,
            evidence_points=0.0,
            total_score=0.0,
            submitted_evidence=list(response_body.get("evidence", [])) if isinstance(response_body, dict) and isinstance(response_body.get("evidence"), list) else [],
            best_expected_evidence=accepted_evidence_sets[0] if accepted_evidence_sets else [],
            matching_count=0,
        )

    submitted_decision: str = response_body["decision"]
    submitted_evidence: list[str] = response_body["evidence"]
    submitted_set = set(submitted_evidence)

    decision_points = 40.0 if submitted_decision == expected_decision else 0.0

    best_ev_points = -1.0
    best_expected: list[str] = accepted_evidence_sets[0] if accepted_evidence_sets else []
    best_matches = 0

    for candidate in accepted_evidence_sets:
        expected_set = set(candidate)
        matches = len(submitted_set & expected_set)
        denom = len(submitted_set) + len(expected_set)
        ev_points = (120.0 * matches / denom) if denom > 0 else 0.0
        if ev_points > best_ev_points:
            best_ev_points = ev_points
            best_expected = candidate
            best_matches = matches

    if best_ev_points < 0:
        best_ev_points = 0.0

    total = round(decision_points + best_ev_points, 2)
    return CaseScore(
        case_id=expected_case_id,
        valid=True,
        invalid_reason=None,
        expected_decision=expected_decision,
        submitted_decision=submitted_decision,
        decision_points=decision_points,
        evidence_points=round(best_ev_points, 2),
        total_score=total,
        submitted_evidence=submitted_evidence,
        best_expected_evidence=best_expected,
        matching_count=best_matches,
    )
