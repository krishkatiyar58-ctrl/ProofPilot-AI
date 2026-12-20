"""Deterministic authority, supersession, and conflict resolution.

Implements the Context War rules without inventing a rigid global authority
hierarchy:
- Unofficial/untrusted messages never set policy, override official records,
  or create conflicts against official records.
- Final policies replace draft policies.
- Explicit official corrections / amendments replace earlier targeted records
  (supporting both full replacement and partial field-level updates).
- Circular supersession or contradictory equal-authority official records are
  preserved as unresolved conflicts (`insufficient_info` unless an independent
  uncontested disqualifier exists).
- When authority cannot be established reliably, uncertainty is flagged.
"""

from dataclasses import dataclass, field
from typing import Any

from app.schemas import (
    ConflictRecord,
    ExtractedCase,
    ExtractedDocument,
    PolicyRule,
    StudentClaim,
    SupersededRecord,
)

BRANCH_CANONICAL: dict[str, str] = {
    "computer science and engineering": "cse",
    "computer science": "cse",
    "cse": "cse",
    "cs": "cse",
    "information technology": "it",
    "it": "it",
    "electronics and communication engineering": "ece",
    "electronics and communication": "ece",
    "electronics & communication": "ece",
    "ece": "ece",
    "electrical and electronics": "eee",
    "electrical": "eee",
    "eee": "eee",
    "mechanical engineering": "me",
    "mechanical": "me",
    "mech": "me",
    "me": "me",
    "civil engineering": "ce",
    "civil": "ce",
    "ce": "ce",
}

PLACEMENT_CANONICAL: dict[str, str] = {
    "unplaced": "unplaced",
    "not placed": "unplaced",
    "no offer": "unplaced",
    "no existing offer": "unplaced",
    "no active offer": "unplaced",
    "no placement": "unplaced",
    "none": "unplaced",
    "placed": "placed",
    "already placed": "placed",
    "holds offer": "placed",
    "has offer": "placed",
    "existing offer": "placed",
    "active offer": "placed",
    "selected": "placed",
}


def normalize_comparable_value(criterion_key: str, value: Any) -> Any:
    """Normalize a rule or claim value for deterministic equality/conflict checks."""
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return round(float(value), 4)
    if isinstance(value, list):
        items = [normalize_comparable_value(criterion_key, item) for item in value]
        return tuple(sorted(str(item) for item in items))
    if isinstance(value, str):
        lowered = value.strip().lower()
        if criterion_key == "branch":
            return BRANCH_CANONICAL.get(lowered, lowered)
        if criterion_key == "placement_status":
            return PLACEMENT_CANONICAL.get(lowered, lowered)
        # Numeric string support (e.g., "7.5" vs 7.5)
        try:
            return round(float(lowered), 4)
        except ValueError:
            return lowered
    return str(value).strip().lower()


def _names_match(doc_name: str | None, target_name: str | None) -> bool:
    """Return True if doc applies to target (or doc does not restrict to someone else)."""
    if not target_name or not doc_name:
        return True
    d = doc_name.strip().lower()
    t = target_name.strip().lower()
    if d == t:
        return True
    # Match first name if one side gives full name and the other gives first name.
    d_tokens = d.split()
    t_tokens = t.split()
    if d_tokens and t_tokens and d_tokens[0] == t_tokens[0]:
        return True
    return False


def _drives_match(doc_drive: str | None, target_drive: str | None) -> bool:
    if not target_drive or not doc_drive:
        return True
    d = doc_drive.strip().lower()
    t = target_drive.strip().lower()
    return d in t or t in d


def _detect_supersession_cycles(docs: list[ExtractedDocument]) -> set[tuple[str, str]]:
    """Return pairs participating in direct or indirect supersession cycles."""
    edges: dict[str, list[str]] = {
        doc.doc_id: list(doc.authority.supersedes_doc_ids) for doc in docs
    }
    cycle_pairs: set[tuple[str, str]] = set()

    def can_reach(start: str, target: str, visited: set[str]) -> bool:
        for nxt in edges.get(start, []):
            if nxt == target:
                return True
            if nxt not in visited:
                visited.add(nxt)
                if can_reach(nxt, target, visited):
                    return True
        return False

    for src, targets in edges.items():
        for dst in targets:
            if can_reach(dst, src, {dst}):
                cycle_pairs.add((src, dst))
    return cycle_pairs


@dataclass
class ResolvedCase:
    """Resolved active facts, conflicts, and supersession history."""

    effective_policy_rules: dict[str, PolicyRule] = field(default_factory=dict)
    conflicted_policy_rules: dict[str, list[PolicyRule]] = field(default_factory=dict)
    effective_student_claims: dict[str, StudentClaim] = field(default_factory=dict)
    conflicted_student_claims: dict[str, list[StudentClaim]] = field(default_factory=dict)
    conflicts: list[ConflictRecord] = field(default_factory=list)
    superseded_records: list[SupersededRecord] = field(default_factory=list)
    fully_superseded_doc_ids: set[str] = field(default_factory=set)
    partially_superseded_doc_ids: set[str] = field(default_factory=set)
    conflicting_doc_ids: set[str] = field(default_factory=set)
    unofficial_doc_ids: set[str] = field(default_factory=set)
    uncertainty_notes: list[str] = field(default_factory=list)
    effective_policy_ids: list[str] = field(default_factory=list)


def _record_supersession(
    superseded: list[SupersededRecord],
    seen: set[tuple[str, str]],
    old_id: str,
    new_id: str,
    reason: str,
) -> None:
    key = (old_id, new_id)
    if old_id != new_id and key not in seen:
        seen.add(key)
        superseded.append(
            SupersededRecord(
                superseded_doc_id=old_id,
                replaced_by_doc_id=new_id,
                reason=reason,
            )
        )


def _filter_authority_candidates(
    items: list[tuple[ExtractedDocument, Any]],
    field_key: str,
    scope: str,
    uncertainty_notes: list[str],
) -> list[tuple[ExtractedDocument, Any]]:
    """Prefer explicitly official records over ambiguous ones without guessing a hierarchy."""
    official = [(d, item) for d, item in items if d.authority.is_official is True]
    unclear = [(d, item) for d, item in items if d.authority.is_official is None]
    if official and unclear:
        unclear_ids = ", ".join(d.doc_id for d, _ in unclear)
        uncertainty_notes.append(
            f"{scope} '{field_key}': ignored ambiguous-authority doc(s) ({unclear_ids}) "
            "because explicitly official record(s) exist."
        )
        return official
    if unclear and not official:
        unclear_ids = ", ".join(d.doc_id for d, _ in unclear)
        uncertainty_notes.append(
            f"{scope} '{field_key}': authority could not be verified reliably for doc(s) ({unclear_ids})."
        )
        return unclear
    return official


def _resolve_field_entries(
    entries: list[tuple[ExtractedDocument, Any]],
    criterion_key: str,
    scope: str,
    cycle_pairs: set[tuple[str, str]],
    superseded_records: list[SupersededRecord],
    superseded_seen: set[tuple[str, str]],
    partial_superseded_ids: set[str],
    uncertainty_notes: list[str],
    is_policy: bool,
) -> list[tuple[ExtractedDocument, Any]]:
    """Resolve supersession for a single criterion across candidate documents."""
    if len(entries) <= 1:
        return entries

    # Step 1: Respect explicit official-vs-ambiguous distinction only.
    active = _filter_authority_candidates(entries, criterion_key, scope, uncertainty_notes)
    if len(active) <= 1:
        return active

    dropped_ids: set[str] = set()

    # Step 2: Explicit `supersedes_doc_ids` references (ignoring circular pairs).
    for doc_new, _ in active:
        for old_id in doc_new.authority.supersedes_doc_ids:
            if (doc_new.doc_id, old_id) in cycle_pairs:
                uncertainty_notes.append(
                    f"Circular supersession detected between {doc_new.doc_id} and {old_id} "
                    f"for '{criterion_key}'; treating as unresolved conflict."
                )
                continue
            for doc_old, _ in active:
                if doc_old.doc_id == old_id and doc_old.doc_id not in dropped_ids:
                    dropped_ids.add(old_id)
                    partial_superseded_ids.add(old_id)
                    _record_supersession(
                        superseded_records,
                        superseded_seen,
                        old_id,
                        doc_new.doc_id,
                        f"{doc_new.doc_id} explicitly supersedes {old_id} for '{criterion_key}'.",
                    )

    active = [(d, item) for d, item in active if d.doc_id not in dropped_ids]
    if len(active) <= 1:
        return active

    # Step 3: Policy-specific rule — final policy replaces draft policy.
    if is_policy:
        finals = [(d, item) for d, item in active if d.authority.is_final and not d.authority.is_draft]
        drafts = [(d, item) for d, item in active if d.authority.is_draft]
        if finals and drafts:
            replacer = finals[0][0]
            for draft_doc, _ in drafts:
                partial_superseded_ids.add(draft_doc.doc_id)
                _record_supersession(
                    superseded_records,
                    superseded_seen,
                    draft_doc.doc_id,
                    replacer.doc_id,
                    f"Final policy ({replacer.doc_id}) replaces draft policy ({draft_doc.doc_id}).",
                )
            active = [(d, item) for d, item in active if not d.authority.is_draft]
            if len(active) <= 1:
                return active

        # Partial amendment/corrigendum replaces non-amendment base rule when clearly newer
        # OR when explicitly marked as an amendment/correction with no competing amendment.
        amendments = [
            (d, item)
            for d, item in active
            if (d.classification == "policy_amendment" or d.authority.is_explicit_correction)
            and not d.authority.is_draft
        ]
        bases = [(d, item) for d, item in active if (d, item) not in amendments]
        if len(amendments) == 1 and bases:
            amend_doc = amendments[0][0]
            can_replace_bases = True
            for base_doc, _ in bases:
                if (
                    amend_doc.effective_date
                    and base_doc.effective_date
                    and amend_doc.effective_date < base_doc.effective_date
                ):
                    can_replace_bases = False
                    break
            if can_replace_bases:
                for base_doc, _ in bases:
                    partial_superseded_ids.add(base_doc.doc_id)
                    _record_supersession(
                        superseded_records,
                        superseded_seen,
                        base_doc.doc_id,
                        amend_doc.doc_id,
                        f"Official policy amendment ({amend_doc.doc_id}) updates '{criterion_key}' from {base_doc.doc_id}.",
                    )
                return amendments

    # Step 4: Official correction replaces earlier record for the same criterion.
    if not is_policy:
        corrections = [
            (d, item)
            for d, item in active
            if (d.authority.is_explicit_correction or d.classification == "correction")
            and not d.authority.is_draft
        ]
        non_corrections = [(d, item) for d, item in active if (d, item) not in corrections]
        if corrections and non_corrections:
            # Find corrections that are not clearly older than a non-correction.
            if len(corrections) == 1:
                corr_doc = corrections[0][0]
                replace_targets = []
                for base_doc, _ in non_corrections:
                    if corr_doc.effective_date and base_doc.effective_date:
                        if corr_doc.effective_date >= base_doc.effective_date:
                            replace_targets.append(base_doc)
                        else:
                            uncertainty_notes.append(
                                f"Correction {corr_doc.doc_id} ({corr_doc.effective_date}) is dated earlier "
                                f"than {base_doc.doc_id} ({base_doc.effective_date}) for '{criterion_key}'."
                            )
                    else:
                        replace_targets.append(base_doc)
                if len(replace_targets) == len(non_corrections):
                    for base_doc in replace_targets:
                        partial_superseded_ids.add(base_doc.doc_id)
                        _record_supersession(
                            superseded_records,
                            superseded_seen,
                            base_doc.doc_id,
                            corr_doc.doc_id,
                            f"Official correction ({corr_doc.doc_id}) replaces earlier record ({base_doc.doc_id}) for '{criterion_key}'.",
                        )
                    return corrections
            else:
                # Multiple official corrections: keep the unambiguously latest one if unique.
                dated = [(d, item) for d, item in corrections if d.effective_date]
                if len(dated) == len(corrections):
                    latest_date = max(d.effective_date for d, _ in dated)  # type: ignore[type-var]
                    newest = [(d, item) for d, item in dated if d.effective_date == latest_date]
                    if len(newest) == 1:
                        winner = newest[0][0]
                        for doc_old, _ in active:
                            if doc_old.doc_id != winner.doc_id:
                                partial_superseded_ids.add(doc_old.doc_id)
                                _record_supersession(
                                    superseded_records,
                                    superseded_seen,
                                    doc_old.doc_id,
                                    winner.doc_id,
                                    f"Latest dated official correction ({winner.doc_id}, {latest_date}) replaces {doc_old.doc_id} for '{criterion_key}'.",
                                )
                        return newest
                uncertainty_notes.append(
                    f"Multiple official corrections exist for '{criterion_key}' without a single unambiguous latest date."
                )

    return active


def resolve_case(extracted: ExtractedCase) -> ResolvedCase:
    """Resolve effective policy rules, student claims, supersessions, and conflicts."""
    resolved = ResolvedCase(uncertainty_notes=list(extracted.uncertainty_notes))
    superseded_seen: set[tuple[str, str]] = set()
    cycle_pairs = _detect_supersession_cycles(extracted.documents)

    authoritative_docs: list[ExtractedDocument] = []
    for doc in extracted.documents:
        if doc.authority.is_official is False or doc.classification == "unofficial_message":
            resolved.unofficial_doc_ids.add(doc.doc_id)
            continue
        authoritative_docs.append(doc)

    # Track document-level full explicit supersession (non-partial replacements and final-over-draft).
    for doc in authoritative_docs:
        if doc.authority.is_draft:
            continue
        for old_id in doc.authority.supersedes_doc_ids:
            if (doc.doc_id, old_id) in cycle_pairs:
                continue
            target = next((d for d in authoritative_docs if d.doc_id == old_id), None)
            if not target:
                continue
            # If the replacing doc is a partial amendment, track field-level only.
            is_partial = (
                doc.classification == "policy_amendment"
                and any(r.is_partial_amendment for r in doc.policy_rules)
            )
            if not is_partial:
                resolved.partially_superseded_doc_ids.add(old_id)
                _record_supersession(
                    resolved.superseded_records,
                    superseded_seen,
                    old_id,
                    doc.doc_id,
                    f"{doc.doc_id} explicitly supersedes {old_id}.",
                )

    # Group policy rules by criterion_key (filtered to target drive when specified).
    policy_by_key: dict[str, list[tuple[ExtractedDocument, PolicyRule]]] = {}
    for doc in authoritative_docs:
        if not doc.policy_rules:
            continue
        if not _drives_match(doc.target_drive, extracted.target_drive):
            continue
        for rule in doc.policy_rules:
            policy_by_key.setdefault(rule.criterion_key, []).append((doc, rule))

    # Detect draft policy docs completely replaced by a final policy for the drive.
    draft_policy_docs = [
        d for d in authoritative_docs if d.policy_rules and d.authority.is_draft and _drives_match(d.target_drive, extracted.target_drive)
    ]
    final_policy_docs = [
        d for d in authoritative_docs if d.policy_rules and d.authority.is_final and not d.authority.is_draft and _drives_match(d.target_drive, extracted.target_drive)
    ]
    if final_policy_docs and draft_policy_docs:
        replacer = final_policy_docs[0]
        for draft_doc in draft_policy_docs:
            resolved.fully_superseded_doc_ids.add(draft_doc.doc_id)
            _record_supersession(
                resolved.superseded_records,
                superseded_seen,
                draft_doc.doc_id,
                replacer.doc_id,
                f"Final policy ({replacer.doc_id}) replaces draft policy ({draft_doc.doc_id}).",
            )

    # Resolve each policy criterion.
    active_policy_doc_ids: set[str] = set()
    for key, entries in policy_by_key.items():
        # Drop rules from draft docs if a final policy exists for the drive.
        if final_policy_docs:
            entries = [(d, r) for d, r in entries if not d.authority.is_draft]
        if not entries:
            continue

        remaining = _resolve_field_entries(
            entries=entries,
            criterion_key=key,
            scope="policy",
            cycle_pairs=cycle_pairs,
            superseded_records=resolved.superseded_records,
            superseded_seen=superseded_seen,
            partial_superseded_ids=resolved.partially_superseded_doc_ids,
            uncertainty_notes=resolved.uncertainty_notes,
            is_policy=True,
        )

        # Group remaining rules by normalized (operator, value).
        distinct: dict[tuple[str, Any], PolicyRule] = {}
        for _, rule in remaining:
            sig = (rule.operator, normalize_comparable_value(key, rule.expected_value))
            distinct.setdefault(sig, rule)

        if len(distinct) == 1:
            winner = next(iter(distinct.values()))
            resolved.effective_policy_rules[key] = winner
            active_policy_doc_ids.add(winner.source_doc_id)
        else:
            conflict_rules = [rule for _, rule in remaining]
            conflict_doc_ids = sorted({r.source_doc_id for r in conflict_rules})
            resolved.conflicted_policy_rules[key] = conflict_rules
            resolved.conflicting_doc_ids.update(conflict_doc_ids)
            descriptions = [f"{r.source_doc_id}: {r.operator} {r.expected_value}" for r in conflict_rules]
            resolved.conflicts.append(
                ConflictRecord(
                    scope="policy",
                    field_key=key,
                    description=f"Unresolved policy conflict on '{key}' ({'; '.join(descriptions)}).",
                    document_ids=conflict_doc_ids,
                    uncertainty_note="Equal or unresolved authority across active policy documents.",
                )
            )

    resolved.effective_policy_ids = sorted(active_policy_doc_ids)

    # Group student claims by criterion_key (filtered to target student).
    claims_by_key: dict[str, list[tuple[ExtractedDocument, StudentClaim]]] = {}
    for doc in authoritative_docs:
        if not doc.student_claims:
            continue
        if doc.target_student and not _names_match(doc.target_student, extracted.target_student):
            continue
        for claim in doc.student_claims:
            if claim.student_name and not _names_match(claim.student_name, extracted.target_student):
                continue
            claims_by_key.setdefault(claim.criterion_key, []).append((doc, claim))

    # Resolve each student criterion.
    for key, entries in claims_by_key.items():
        remaining = _resolve_field_entries(
            entries=entries,
            criterion_key=key,
            scope="student_record",
            cycle_pairs=cycle_pairs,
            superseded_records=resolved.superseded_records,
            superseded_seen=superseded_seen,
            partial_superseded_ids=resolved.partially_superseded_doc_ids,
            uncertainty_notes=resolved.uncertainty_notes,
            is_policy=False,
        )

        distinct_claims: dict[Any, StudentClaim] = {}
        for _, claim in remaining:
            norm_val = normalize_comparable_value(key, claim.value)
            distinct_claims.setdefault(norm_val, claim)

        if len(distinct_claims) == 1:
            resolved.effective_student_claims[key] = next(iter(distinct_claims.values()))
        else:
            conflict_claims = [claim for _, claim in remaining]
            conflict_doc_ids = sorted({c.source_doc_id for c in conflict_claims})
            resolved.conflicted_student_claims[key] = conflict_claims
            resolved.conflicting_doc_ids.update(conflict_doc_ids)
            descriptions = [f"{c.source_doc_id}: {c.value}" for c in conflict_claims]
            resolved.conflicts.append(
                ConflictRecord(
                    scope="student_record",
                    field_key=key,
                    description=f"Unresolved conflict on student '{key}' ({'; '.join(descriptions)}).",
                    document_ids=conflict_doc_ids,
                    uncertainty_note="Equal or unresolved authority across active official records.",
                )
            )

    # Mark documents whose entire active contribution has been superseded.
    active_ids = set(active_policy_doc_ids) | {
        c.source_doc_id for c in resolved.effective_student_claims.values()
    } | resolved.conflicting_doc_ids
    for doc_id in resolved.partially_superseded_doc_ids:
        if doc_id not in active_ids:
            resolved.fully_superseded_doc_ids.add(doc_id)

    return resolved
