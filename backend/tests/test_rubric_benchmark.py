"""Automated rubric-benchmark tests and invalid-response scoring checks."""

import pytest
from fastapi.testclient import TestClient

from app.main import app
from tests.adversarial_cases import ADVERSARIAL_BENCHMARK
from tests.evaluator import score_submission

client = TestClient(app)


@pytest.mark.parametrize(
    "case",
    ADVERSARIAL_BENCHMARK,
    ids=[entry["request"].case_id for entry in ADVERSARIAL_BENCHMARK],
)
def test_adversarial_30_doc_rubric_benchmark(case: dict) -> None:
    req = case["request"]
    assert len(req.documents) == 30

    response = client.post("/api/context-war", json=req.model_dump())
    assert response.status_code == 200
    body = response.json()

    valid_ids = {d.id for d in req.documents}
    score = score_submission(
        response_body=body,
        expected_case_id=req.case_id,
        expected_decision=case["expected_decision"],
        accepted_evidence_sets=case["accepted_evidence_sets"],
        valid_doc_ids=valid_ids,
    )

    assert score.valid is True, f"Invalid response: {score.invalid_reason}"
    assert score.decision_points == 40.0, (
        f"{req.case_id}: expected {case['expected_decision']}, got {body['decision']}"
    )
    assert score.evidence_points == 60.0, (
        f"{req.case_id}: submitted {body['evidence']}, best expected {score.best_expected_evidence}"
    )
    assert score.total_score == 100.0


def test_evaluator_gives_zero_for_invalid_responses() -> None:
    valid_ids = {"D1", "D2", "D3"}
    expected_sets = [["D1", "D2"]]

    invalid_bodies = [
        # Extra field
        {"case_id": "C1", "decision": "eligible", "evidence": ["D1", "D2"], "extra": 1},
        # Unknown doc ID
        {"case_id": "C1", "decision": "eligible", "evidence": ["D1", "D99"]},
        # Duplicate doc IDs
        {"case_id": "C1", "decision": "eligible", "evidence": ["D1", "D1"]},
        # Empty evidence
        {"case_id": "C1", "decision": "eligible", "evidence": []},
        # More than 5 evidence IDs
        {"case_id": "C1", "decision": "eligible", "evidence": ["D1", "D2", "D3", "D4", "D5", "D6"]},
        # Missing evidence field
        {"case_id": "C1", "decision": "eligible"},
        # Wrong decision literal
        {"case_id": "C1", "decision": "maybe", "evidence": ["D1", "D2"]},
    ]
    for body in invalid_bodies:
        score = score_submission(body, "C1", "eligible", expected_sets, valid_ids | {"D4", "D5", "D6"})
        assert score.valid is False
        assert score.total_score == 0.0


def test_evaluator_formula_and_best_matching_set() -> None:
    # Exact match: 40 + 120*2/(2+2) = 100
    s1 = score_submission(
        {"case_id": "C1", "decision": "ineligible", "evidence": ["P", "B"]},
        "C1",
        "ineligible",
        [["P", "A"], ["P", "B"]],
        {"P", "A", "B"},
    )
    assert s1.total_score == 100.0

    # One extra ID: 40 + 120*2/(3+2) = 40 + 48 = 88.0
    s2 = score_submission(
        {"case_id": "C1", "decision": "ineligible", "evidence": ["P", "A", "B"]},
        "C1",
        "ineligible",
        [["P", "A"], ["P", "B"]],
        {"P", "A", "B"},
    )
    assert s2.decision_points == 40.0
    assert s2.evidence_points == 48.0
    assert s2.total_score == 88.0
