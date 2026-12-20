"""Pure Python deterministic eligibility decision engine.

Applies the official Context War rules:
- Final policy replaces its draft (handled by resolver).
- Official correction replaces earlier record (handled by resolver).
- A proven, uncontested disqualifier is sufficient for `ineligible`, even if an
  unrelated field is missing or conflicted.
- If the disqualifying fact itself is conflicted, it is NOT treated as proven.
- Missing requirements or unresolved equal-authority conflicts produce
  `insufficient_info` when there is no proven disqualifier.
- `eligible` requires every policy requirement to be proven satisfied.
"""

from dataclasses import dataclass, field
from typing import Any

from app.schemas import CriterionEvaluation, DecisionType, PolicyRule, StudentClaim
from app.services.resolver import ResolvedCase, normalize_comparable_value


@dataclass
class EvaluationOutcome:
    """Output of deterministic policy evaluation prior to evidence selection."""

    decision: DecisionType
    criteria: list[CriterionEvaluation] = field(default_factory=list)
    missing_requirements: list[str] = field(default_factory=list)
    failing_criteria: list[CriterionEvaluation] = field(default_factory=list)
    conflicted_criteria: list[CriterionEvaluation] = field(default_factory=list)
    passing_criteria: list[CriterionEvaluation] = field(default_factory=list)
    explanation: str = ""
    policy_missing: bool = False


def _to_float(value: Any) -> float | None:
    if isinstance(value, bool):
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _to_bool(value: Any) -> bool | None:
    if isinstance(value, bool):
        return value
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in {"true", "yes", "active", "present", "hold", "placed"}:
            return True
        if lowered in {"false", "no", "none", "nil", "clear", "cleared", "absent", "unplaced"}:
            return False
    return None


def _evaluate_rule(rule: PolicyRule, claim: StudentClaim) -> tuple[bool | None, str]:
    """Compare a single student claim against a policy rule.

    Returns (True/False, explanation_note) or (None, reason) if incomparable.
    """
    key = rule.criterion_key
    op = rule.operator
    expected = rule.expected_value
    actual = claim.value

    if op == "gte":
        act_num = _to_float(actual)
        exp_num = _to_float(expected)
        if act_num is None or exp_num is None:
            return None, f"Cannot compare non-numeric values ({actual!r} >= {expected!r})."
        passed = act_num + 1e-9 >= exp_num
        return passed, f"{act_num} {'meets' if passed else 'is below'} minimum {exp_num}."

    if op == "lte":
        act_num = _to_float(actual)
        exp_num = _to_float(expected)
        if act_num is None or exp_num is None:
            return None, f"Cannot compare non-numeric values ({actual!r} <= {expected!r})."
        passed = act_num <= exp_num + 1e-9
        return passed, f"{act_num} {'is within' if passed else 'exceeds'} maximum {exp_num}."

    if op == "eq":
        norm_act = normalize_comparable_value(key, actual)
        norm_exp = normalize_comparable_value(key, expected)
        passed = norm_act == norm_exp
        return passed, f"Value '{actual}' {'matches' if passed else 'does not match'} required '{expected}'."

    if op == "neq":
        norm_act = normalize_comparable_value(key, actual)
        norm_exp = normalize_comparable_value(key, expected)
        passed = norm_act != norm_exp
        return passed, f"Value '{actual}' {'satisfies' if passed else 'violates'} exclusion '{expected}'."

    if op == "in":
        allowed = expected if isinstance(expected, list) else [expected]
        norm_allowed = {normalize_comparable_value(key, item) for item in allowed}
        norm_act = normalize_comparable_value(key, actual)
        passed = norm_act in norm_allowed
        return passed, f"Value '{actual}' {'is in' if passed else 'is not in'} allowed list {allowed}."

    if op == "not_in":
        disallowed = expected if isinstance(expected, list) else [expected]
        norm_disallowed = {normalize_comparable_value(key, item) for item in disallowed}
        norm_act = normalize_comparable_value(key, actual)
        passed = norm_act not in norm_disallowed
        return passed, f"Value '{actual}' {'is not in' if passed else 'is in'} disallowed list {disallowed}."

    if op == "bool_is":
        act_bool = _to_bool(actual)
        exp_bool = _to_bool(expected)
        if act_bool is None or exp_bool is None:
            return None, f"Cannot evaluate boolean rule ({actual!r} is {expected!r})."
        passed = act_bool == exp_bool
        return passed, f"Value '{actual}' {'matches' if passed else 'violates'} required state '{expected}'."

    # Custom operator: exact normalized string equality fallback.
    norm_act = normalize_comparable_value(key, actual)
    norm_exp = normalize_comparable_value(key, expected)
    passed = norm_act == norm_exp
    return passed, f"Custom check: '{actual}' vs required '{expected}'."


def _format_rule(rule: PolicyRule) -> str:
    if rule.description:
        return rule.description
    return f"{rule.label} {rule.operator} {rule.expected_value}"


def evaluate_case(resolved: ResolvedCase) -> EvaluationOutcome:
    """Evaluate every policy criterion and determine the Context War verdict."""
    outcome = EvaluationOutcome(decision="insufficient_info")

    all_policy_keys = sorted(
        set(resolved.effective_policy_rules.keys()) | set(resolved.conflicted_policy_rules.keys())
    )

    if not all_policy_keys:
        outcome.policy_missing = True
        outcome.missing_requirements.append("effective_placement_policy")
        outcome.explanation = (
            "Insufficient information: no authoritative placement eligibility policy was found "
            "to verify the student's eligibility."
        )
        return outcome

    for key in all_policy_keys:
        # Case 1: Policy rule itself has an unresolved equal-authority conflict.
        if key in resolved.conflicted_policy_rules:
            rules = resolved.conflicted_policy_rules[key]
            doc_ids = sorted({r.source_doc_id for r in rules})
            req_summary = " vs. ".join(f"{r.operator} {r.expected_value} ({r.source_doc_id})" for r in rules)
            evaluation = CriterionEvaluation(
                criterion_key=key,
                label=rules[0].label,
                required_rule=req_summary,
                resolved_value=None,
                status="conflict",
                evidence_ids=doc_ids,
                notes="Unresolved equal-authority conflict in the policy rule itself.",
            )
            outcome.criteria.append(evaluation)
            outcome.conflicted_criteria.append(evaluation)
            continue

        rule = resolved.effective_policy_rules[key]

        # Case 2: Student fact for this criterion has an unresolved equal-authority conflict.
        if key in resolved.conflicted_student_claims:
            claims = resolved.conflicted_student_claims[key]
            doc_ids = sorted({rule.source_doc_id, *(c.source_doc_id for c in claims)})
            val_summary = " vs. ".join(f"{c.value} ({c.source_doc_id})" for c in claims)
            evaluation = CriterionEvaluation(
                criterion_key=key,
                label=rule.label,
                required_rule=_format_rule(rule),
                resolved_value=val_summary,
                status="conflict",
                evidence_ids=doc_ids,
                notes="Student record is conflicted at equal/unresolved authority; cannot treat as proven.",
            )
            outcome.criteria.append(evaluation)
            outcome.conflicted_criteria.append(evaluation)
            continue

        # Case 3: Student fact is missing.
        claim = resolved.effective_student_claims.get(key)
        if claim is None:
            evaluation = CriterionEvaluation(
                criterion_key=key,
                label=rule.label,
                required_rule=_format_rule(rule),
                resolved_value=None,
                status="missing",
                evidence_ids=[rule.source_doc_id],
                notes=f"No official record found for '{key}'.",
            )
            outcome.criteria.append(evaluation)
            outcome.missing_requirements.append(key)
            continue

        # Case 4: Both rule and student claim are uncontested — evaluate!
        passed, note = _evaluate_rule(rule, claim)
        if passed is None:
            evaluation = CriterionEvaluation(
                criterion_key=key,
                label=rule.label,
                required_rule=_format_rule(rule),
                resolved_value=str(claim.value),
                status="missing",
                evidence_ids=[rule.source_doc_id, claim.source_doc_id],
                notes=note,
            )
            outcome.criteria.append(evaluation)
            outcome.missing_requirements.append(key)
        elif passed:
            evaluation = CriterionEvaluation(
                criterion_key=key,
                label=rule.label,
                required_rule=_format_rule(rule),
                resolved_value=str(claim.value),
                status="pass",
                evidence_ids=sorted({rule.source_doc_id, claim.source_doc_id}),
                notes=note,
            )
            outcome.criteria.append(evaluation)
            outcome.passing_criteria.append(evaluation)
        else:
            evaluation = CriterionEvaluation(
                criterion_key=key,
                label=rule.label,
                required_rule=_format_rule(rule),
                resolved_value=str(claim.value),
                status="fail",
                evidence_ids=sorted({rule.source_doc_id, claim.source_doc_id}),
                notes=f"Proven disqualifier: {note}",
            )
            outcome.criteria.append(evaluation)
            outcome.failing_criteria.append(evaluation)

    # Final Context War decision priority:
    # 1. Any proven, uncontested disqualifier -> ineligible
    if outcome.failing_criteria:
        outcome.decision = "ineligible"
        failed_names = ", ".join(c.label for c in outcome.failing_criteria)
        outcome.explanation = (
            f"Ineligible: proven, uncontested disqualifier(s) found for {failed_names}."
        )
        if outcome.missing_requirements or outcome.conflicted_criteria:
            outcome.explanation += (
                " Other unrelated fields are missing or conflicted, but one proven "
                "disqualifier is sufficient for ineligible."
            )
        return outcome

    # 2. Unresolved conflicts or missing requirements -> insufficient_info
    if outcome.conflicted_criteria or outcome.missing_requirements:
        outcome.decision = "insufficient_info"
        parts: list[str] = []
        if outcome.conflicted_criteria:
            c_names = ", ".join(c.label for c in outcome.conflicted_criteria)
            parts.append(f"unresolved equal-authority conflict(s) on {c_names}")
        if outcome.missing_requirements:
            m_names = ", ".join(outcome.missing_requirements)
            parts.append(f"missing official record(s) for {m_names}")
        outcome.explanation = "Insufficient information: " + " and ".join(parts) + "."
        return outcome

    # 3. Every requirement is proven satisfied -> eligible
    outcome.decision = "eligible"
    passed_names = ", ".join(c.label for c in outcome.passing_criteria)
    outcome.explanation = (
        f"Eligible: every effective policy requirement ({passed_names}) is proven satisfied "
        "by active authoritative records with no unresolved conflicts."
    )
    return outcome
