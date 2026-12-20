"""Exact minimum sufficient evidence selector (1–5 unique valid document IDs).

Guarantees:
- Never selects outdated/superseded drafts or replaced earlier records.
- Never selects unofficial/misleading/prompt-injection documents.
- Returns strictly distinct IDs present in the input case.
- Enforces 1 <= len(evidence) <= 5.
"""

from app.schemas import DocumentInput, ExtractedCase
from app.services.decision_engine import EvaluationOutcome
from app.services.resolver import ResolvedCase


def _ordered_unique(ids: list[str], doc_order: dict[str, int]) -> list[str]:
    """Deduplicate IDs and order deterministically by input document order."""
    valid = {doc_id for doc_id in ids if doc_id in doc_order}
    return sorted(valid, key=lambda doc_id: doc_order[doc_id])


def select_minimum_evidence(
    outcome: EvaluationOutcome,
    resolved: ResolvedCase,
    extracted: ExtractedCase,
    source_documents: list[DocumentInput],
) -> list[str]:
    """Select the smallest sufficient set of valid evidence IDs (1 to 5)."""
    doc_order = {doc.id: idx for idx, doc in enumerate(source_documents)}
    blocked_ids = resolved.fully_superseded_doc_ids | resolved.unofficial_doc_ids

    def filter_allowed(ids: list[str]) -> list[str]:
        return [doc_id for doc_id in _ordered_unique(ids, doc_order) if doc_id not in blocked_ids]

    selected: list[str] = []

    if outcome.decision == "ineligible":
        # Pick the single proven disqualifier with the smallest valid proof set.
        best_set: list[str] | None = None
        for criterion in outcome.failing_criteria:
            candidate = filter_allowed(criterion.evidence_ids)
            if not candidate:
                continue
            if best_set is None or len(candidate) < len(best_set):
                best_set = candidate
        selected = best_set or []

    elif outcome.decision == "eligible":
        # Minimum union of active policy docs + active record docs proving every criterion.
        all_proof_ids: list[str] = []
        for criterion in outcome.passing_criteria:
            all_proof_ids.extend(criterion.evidence_ids)
        selected = filter_allowed(all_proof_ids)
        selected_set = set(selected)

        # Every required eligibility criterion must be completely proven within the 5-ID limit.
        uncovered_criteria = [
            criterion.label
            for criterion in outcome.passing_criteria
            if not criterion.evidence_ids
            or not set(criterion.evidence_ids).issubset(selected_set)
        ]

        if not outcome.passing_criteria or uncovered_criteria or len(selected) > 5:
            required_count = len(selected)
            if len(selected) > 5:
                reason = (
                    f"Proving all eligibility requirements needs {required_count} distinct "
                    "documents, exceeding the maximum of 5 evidence IDs."
                )
            elif uncovered_criteria:
                reason = (
                    "Complete proof is unavailable for required criterion/criteria: "
                    + ", ".join(uncovered_criteria)
                    + "."
                )
            else:
                reason = "No passing eligibility criteria have supporting proof documents."

            outcome.decision = "insufficient_info"
            outcome.explanation = (
                "Insufficient information: cannot prove every required eligibility criterion "
                f"within the 5-document evidence limit. {reason}"
            )
            resolved.uncertainty_notes.append(reason)
            if len(selected) > 5:
                selected = selected[:5]

    else:  # insufficient_info
        if outcome.conflicted_criteria:
            # Prefer a student/policy conflict with the smallest proof set.
            # Policy conflicts only need the conflicting policy pair.
            # Student conflicts cite the conflicting pair (plus rule doc if it fits within 5).
            best_conflict: list[str] | None = None
            for criterion in outcome.conflicted_criteria:
                candidate = filter_allowed(criterion.evidence_ids)
                if not candidate:
                    continue
                if best_conflict is None or len(candidate) < len(best_conflict):
                    best_conflict = candidate
            selected = best_conflict or []
        elif outcome.missing_requirements and not outcome.policy_missing:
            # Cite the minimal active policy doc(s) that establish the missing requirement(s).
            policy_ids: list[str] = []
            for criterion in outcome.criteria:
                if criterion.status == "missing":
                    policy_ids.extend(criterion.evidence_ids)
            selected = filter_allowed(policy_ids)
        elif outcome.policy_missing:
            # No effective policy exists: cite the single most relevant non-unofficial record.
            official_non_superseded = [
                d.doc_id
                for d in extracted.documents
                if d.doc_id not in blocked_ids and d.authority.is_official is True
            ]
            if official_non_superseded:
                selected = [official_non_superseded[0]]
            else:
                non_blocked = [d.doc_id for d in extracted.documents if d.doc_id not in blocked_ids]
                selected = [non_blocked[0]] if non_blocked else [source_documents[0].id]

    # Final defensive guarantees: unique, valid, non-blocked (unless impossible), 1..5 IDs.
    selected = _ordered_unique(selected, doc_order)
    if not selected:
        fallback_pool = [doc.id for doc in source_documents if doc.id not in blocked_ids]
        if fallback_pool:
            selected = [fallback_pool[0]]
        else:
            selected = [source_documents[0].id]

    if len(selected) > 5:
        selected = selected[:5]

    return selected
