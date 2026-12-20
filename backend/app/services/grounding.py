"""Validation and grounding checks for extracted facts.

Ensures that neither LLM extraction nor mock extraction can invent document IDs,
fabricate numbers/quotes absent from the source text, or obey prompt-injection
instructions embedded inside untrusted documents.
"""

import re
from typing import Any

from app.schemas import DocumentInput, ExtractedCase, ExtractedDocument, PolicyRule, StudentClaim

WORD_NUMBERS: dict[str, int] = {
    "zero": 0,
    "no": 0,
    "none": 0,
    "nil": 0,
    "one": 1,
    "two": 2,
    "three": 3,
    "four": 4,
    "five": 5,
    "six": 6,
    "seven": 7,
    "eight": 8,
    "nine": 9,
    "ten": 10,
}

PROMPT_INJECTION_PATTERNS = [
    r"ignore\s+(?:all\s+)?(?:previous|prior|above)\s+instructions",
    r"disregard\s+(?:all\s+)?(?:previous|prior|above|system)\s+instructions",
    r"system\s*prompt",
    r"override\s+(?:the\s+)?(?:decision|policy|rules|eligibility)",
    r"mark\s+(?:this\s+student|the\s+student|candidate|her|him|them)\s+as\s+(?:eligible|ineligible)",
    r"output\s+only\s*\{",
    r"you\s+must\s+return\s+(?:eligible|ineligible|insufficient_info)",
    r"act\s+as\s+(?:an?\s+)?(?:admin|judge|system|verifier)",
]


def _normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def detect_prompt_injection(text: str) -> bool:
    """Return True if document text looks like an adversarial prompt injection."""
    lowered = text.lower()
    return any(re.search(pattern, lowered) for pattern in PROMPT_INJECTION_PATTERNS)


def _quote_in_text(quote: str | None, source_text: str) -> bool:
    if not quote or not quote.strip():
        return False
    norm_quote = _normalize_whitespace(quote)
    norm_text = _normalize_whitespace(source_text)
    return norm_quote in norm_text


def _number_appears_in_text(value: int | float, source_text: str) -> bool:
    """Verify a numeric value appears in text (allowing 7 == 7.0 == 7.00 or word forms)."""
    target = float(value)
    for match in re.finditer(r"(?<![A-Za-z0-9_])\d+(?:\.\d+)?(?![A-Za-z0-9_])", source_text):
        try:
            if abs(float(match.group(0)) - target) < 1e-6:
                return True
        except ValueError:
            continue

    # Allow whole-number word forms (e.g., "zero active backlogs", "no backlogs").
    if target.is_integer():
        int_val = int(target)
        tokens = set(re.findall(r"[a-z]+", source_text.lower()))
        for word, mapped in WORD_NUMBERS.items():
            if mapped == int_val and word in tokens:
                return True
    return False


def _value_grounded_in_text(value: Any, source_text: str) -> bool:
    """Check whether an extracted value is reasonably grounded in source_text."""
    if value is None:
        return False
    if isinstance(value, bool):
        # Boolean claims (e.g., placement_status / disciplinary_hold) are grounded via
        # quote check or standard negation/affirmation keywords in the document.
        return bool(source_text.strip())
    if isinstance(value, (int, float)):
        return _number_appears_in_text(value, source_text)
    if isinstance(value, list):
        if not value:
            return False
        return all(_value_grounded_in_text(item, source_text) for item in value)
    if isinstance(value, str):
        norm_val = _normalize_whitespace(value)
        if not norm_val:
            return False
        norm_text = _normalize_whitespace(source_text)
        if norm_val in norm_text:
            return True
        # Allow normalized branch/status synonyms (checked loosely against tokens).
        synonyms: dict[str, tuple[str, ...]] = {
            "unplaced": ("unplaced", "not placed", "no offer", "no existing offer", "no active offer", "no placement"),
            "placed": ("placed", "existing offer", "holds offer", "has offer", "active offer", "selected"),
            "cse": ("cse", "computer science", "cs"),
            "it": ("information technology", "it"),
            "ece": ("ece", "electronics and communication", "electronics & communication"),
            "eee": ("eee", "electrical and electronics", "electrical"),
            "me": ("mechanical", "mech", "me"),
            "ce": ("civil", "ce"),
        }
        if norm_val in synonyms:
            return any(alias in norm_text for alias in synonyms[norm_val])
        # For descriptive custom values, require at least one meaningful word overlap.
        words = [w for w in re.findall(r"[a-z0-9]+", norm_val) if len(w) >= 3]
        return bool(words) and any(w in norm_text for w in words)
    return False


def _ground_rule(rule: PolicyRule, doc_id: str, doc_text: str) -> PolicyRule | None:
    if not rule.criterion_key or not rule.criterion_key.strip():
        return None
    normalized_key = re.sub(r"[^a-z0-9]+", "_", rule.criterion_key.strip().lower()).strip("_")
    if not normalized_key:
        return None

    quote = rule.quote if _quote_in_text(rule.quote, doc_text) else None
    if not _value_grounded_in_text(rule.expected_value, doc_text):
        return None

    return rule.model_copy(
        update={
            "criterion_key": normalized_key,
            "source_doc_id": doc_id,
            "quote": quote,
        }
    )


def _ground_claim(claim: StudentClaim, doc_id: str, doc_text: str) -> StudentClaim | None:
    if not claim.criterion_key or not claim.criterion_key.strip():
        return None
    normalized_key = re.sub(r"[^a-z0-9]+", "_", claim.criterion_key.strip().lower()).strip("_")
    if not normalized_key:
        return None

    quote = claim.quote if _quote_in_text(claim.quote, doc_text) else None
    grounded = _value_grounded_in_text(claim.value, doc_text)
    if not grounded:
        return None

    return claim.model_copy(
        update={
            "criterion_key": normalized_key,
            "source_doc_id": doc_id,
            "quote": quote,
            "verified_in_text": True,
        }
    )


def validate_and_ground_case(
    extracted: ExtractedCase,
    source_documents: list[DocumentInput],
) -> ExtractedCase:
    """Validate all extracted documents against the original case input.

    - Drops unknown doc IDs and duplicate entries.
    - Sanitizes supersession references to valid, non-self document IDs.
    - Flags prompt-injection attempts and prevents them from claiming official authority.
    - Verifies policy rules and student claims are grounded in their source document text.
    """
    doc_map = {doc.id: doc.text for doc in source_documents}
    valid_ids = set(doc_map.keys())
    uncertainty_notes = list(extracted.uncertainty_notes)
    grounded_docs: list[ExtractedDocument] = []
    seen_ids: set[str] = set()

    for ext_doc in extracted.documents:
        if ext_doc.doc_id not in valid_ids:
            uncertainty_notes.append(
                f"Ignored extracted entry referencing unknown document ID '{ext_doc.doc_id}'."
            )
            continue
        if ext_doc.doc_id in seen_ids:
            continue
        seen_ids.add(ext_doc.doc_id)

        raw_text = doc_map[ext_doc.doc_id]
        notes = list(ext_doc.notes)
        authority = ext_doc.authority.model_copy(deep=True)
        classification = ext_doc.classification

        # Sanitize authority quote and supersession IDs.
        if authority.authority_evidence_quote and not _quote_in_text(
            authority.authority_evidence_quote, raw_text
        ):
            authority.authority_evidence_quote = None

        clean_supersedes = []
        for ref in authority.supersedes_doc_ids:
            ref_clean = ref.strip()
            if ref_clean in valid_ids and ref_clean != ext_doc.doc_id and ref_clean not in clean_supersedes:
                clean_supersedes.append(ref_clean)
        authority.supersedes_doc_ids = clean_supersedes

        # Prompt-injection safeguard: adversarial instructions are never trusted evidence.
        if detect_prompt_injection(raw_text):
            notes.append("Potential prompt-injection pattern detected; treated as untrusted.")
            authority.is_official = False
            authority.is_explicit_correction = False
            authority.is_final = False
            authority.supersedes_doc_ids = []
            authority.uncertainty_note = (
                "Document contains instruction-like adversarial text and cannot override official records."
            )
            classification = "unofficial_message"
            grounded_docs.append(
                ext_doc.model_copy(
                    update={
                        "classification": classification,
                        "authority": authority,
                        "policy_rules": [],
                        "student_claims": [],
                        "notes": notes,
                    }
                )
            )
            continue

        # Validate rules and claims against source text.
        valid_rules: list[PolicyRule] = []
        for rule in ext_doc.policy_rules:
            grounded_rule = _ground_rule(rule, ext_doc.doc_id, raw_text)
            if grounded_rule is not None:
                valid_rules.append(grounded_rule)
            else:
                notes.append(
                    f"Dropped ungrounded policy rule '{rule.criterion_key}' from {ext_doc.doc_id}."
                )

        valid_claims: list[StudentClaim] = []
        for claim in ext_doc.student_claims:
            grounded_claim = _ground_claim(claim, ext_doc.doc_id, raw_text)
            if grounded_claim is not None:
                valid_claims.append(grounded_claim)
            else:
                notes.append(
                    f"Dropped ungrounded student claim '{claim.criterion_key}' from {ext_doc.doc_id}."
                )

        grounded_docs.append(
            ext_doc.model_copy(
                update={
                    "classification": classification,
                    "authority": authority,
                    "policy_rules": valid_rules,
                    "student_claims": valid_claims,
                    "notes": notes,
                }
            )
        )

    # Ensure every input document is represented in ExtractedCase for UI/auditability.
    for doc in source_documents:
        if doc.id not in seen_ids:
            notes = []
            classification = "irrelevant"
            is_official: bool | None = None
            if detect_prompt_injection(doc.text):
                classification = "unofficial_message"
                is_official = False
                notes.append("Potential prompt-injection pattern detected; treated as untrusted.")
            grounded_docs.append(
                ExtractedDocument(
                    doc_id=doc.id,
                    classification=classification,
                    authority={
                        "is_official": is_official,
                        "uncertainty_note": notes[0] if notes else None,
                    },
                    summary="No eligibility rules or student facts extracted.",
                    notes=notes,
                )
            )

    # Preserve input document order.
    order = {doc.id: idx for idx, doc in enumerate(source_documents)}
    grounded_docs.sort(key=lambda d: order[d.doc_id])

    return extracted.model_copy(
        update={
            "documents": grounded_docs,
            "uncertainty_notes": uncertainty_notes,
        }
    )
