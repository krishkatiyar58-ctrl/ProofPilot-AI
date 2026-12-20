"""Deterministic offline mock extractor for Context War testing.

Extracts document classifications, authority clues, supersession references,
dynamic policy rules, and student claims directly from document text without
calling any external LLM API. Every extracted document passes through the same
grounding validator used by the Gemini extractor.
"""

import re
from datetime import datetime
from typing import Any

from app.schemas import (
    AuthoritySignal,
    ContextWarRequest,
    DocumentType,
    ExtractedCase,
    ExtractedDocument,
    PolicyRule,
    StudentClaim,
)
from app.services.grounding import detect_prompt_injection, validate_and_ground_case

MONTHS = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

BRANCH_ALIASES: dict[str, str] = {
    "computer science and engineering": "CSE",
    "computer science": "CSE",
    "cse": "CSE",
    "cs": "CSE",
    "information technology": "IT",
    "it": "IT",
    "electronics and communication engineering": "ECE",
    "electronics and communication": "ECE",
    "electronics & communication": "ECE",
    "ece": "ECE",
    "electrical and electronics": "EEE",
    "electrical": "EEE",
    "eee": "EEE",
    "mechanical engineering": "ME",
    "mechanical": "ME",
    "mech": "ME",
    "me": "ME",
    "civil engineering": "CE",
    "civil": "CE",
    "ce": "CE",
    "data science": "DS",
    "ai": "AI",
    "aiml": "AIML",
}

UNOFFICIAL_MARKERS = [
    "whatsapp",
    "group chat",
    "rumor",
    "rumour",
    "unverified",
    "heard from",
    "friend told",
    "my friend",
    "peer chat",
    "peer message",
    "peer note",
    "student forum",
    "senior student",
    "senior message",
    "senior said",
    "final-year senior",
    "message from final-year",
    "batchmate",
    "classmate",
    "roommate",
    "unofficial",
    "gossip",
    "reddit",
    "telegram",
    "discord",
    "i think",
    "pretty sure",
    "maybe ",
    "someone said",
    "forwarded message",
    "not confirmed",
    "personal guess",
]

OFFICIAL_ROLE_PATTERNS: list[tuple[str, str]] = [
    (r"controller of examinations?", "Controller of Examinations"),
    (r"academic\s+registrar|office of the registrar|\bregistrar\b", "Registrar"),
    (r"dean\s+(?:of\s+)?academics?", "Dean of Academics"),
    (r"training\s*(?:&|and)\s*placement\s*(?:cell|office|department)|\btpo\b|\btpc\b|placement\s+(?:cell|office)", "Training & Placement Office"),
    (r"examination\s+(?:cell|office|branch)", "Examination Office"),
    (r"department\s+office|head of department|\bhod\b", "Department Office"),
    (r"hr\s+(?:eligibility|team|policy|department)|company\s+recruiter|talent\s+acquisition", "Company HR"),
    (r"academic\s+office", "Academic Office"),
]

OFFICIAL_GENERIC_MARKERS = [
    "official record",
    "official notice",
    "official policy",
    "official correction",
    "official transcript",
    "official circular",
    "verified transcript",
    "semester grade card",
    "final eligibility policy",
    "final placement policy",
    "corrigendum",
    "addendum",
    "amendment",
    "circular no",
    "ref no",
]

DRAFT_MARKERS = [
    r"\bdraft\b",
    r"\btentative\b",
    r"\bpreliminary\b",
    r"\bproposed\s+policy\b",
    r"\bunder\s+review\b",
    r"\bnot\s+final\b",
]

FINAL_MARKERS = [
    r"\bfinal\s+(?:placement\s+)?(?:eligibility\s+)?policy\b",
    r"\bfinal\s+version\b",
    r"\bfinal\s+approved\b",
    r"\bapproved\s+policy\b",
    r"\bstatus\s*:\s*final\b",
    r"\bfinal\s+criteria\b",
    r"\bconfirmed\s+policy\b",
]

CORRECTION_MARKERS = [
    r"\bofficial\s+correction\b",
    r"\bcorrection\s+notice\b",
    r"\bcorrigendum\b",
    r"\bamendment\b",
    r"\baddendum\b",
    r"\brevised\s+(?:record|transcript|policy|criteria|notice)\b",
    r"\bupdated\s+(?:official\s+)?(?:record|transcript|cgpa|backlog|policy|criteria)\b",
    r"\brectification\b",
    r"\bcorrects\b",
    r"\bsupersedes\b",
    r"\breplaces\b",
]


def _extract_target_from_question(question: str) -> tuple[str | None, str | None]:
    """Extract target student name and drive/company name from the question."""
    student: str | None = None
    drive: str | None = None

    student_patterns = [
        r"(?:[Ii]s|[Dd]oes|[Cc]an|[Ww]ill)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\s+(?:eligible|qualify|qualified|meet|allowed)",
        r"[Ee]ligibility\s+(?:of|for)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b",
        r"[Ss]tudent\s*:\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)",
    ]
    for pattern in student_patterns:
        match = re.search(pattern, question)
        if match:
            candidate = match.group(1).strip()
            if candidate.lower() not in {"the", "this", "student", "candidate", "a", "an"}:
                student = candidate
                break

    drive_patterns = [
        r"for\s+(?:the\s+)?([A-Z][A-Za-z0-9&\.\-\s]{1,40}?)(?:\s+(?:placement\s+drive|campus\s+drive|drive|role|internship|position))?(?:\?|$|\.)",
    ]
    for pattern in drive_patterns:
        match = re.search(pattern, question)
        if match:
            raw_drive = match.group(1).strip()
            # Clean trailing noise words.
            raw_drive = re.sub(r"\s+(?:placement|campus|recruitment)\s*$", "", raw_drive, flags=re.I).strip()
            if raw_drive and raw_drive.lower() != (student or "").lower():
                drive = raw_drive
                break

    return student, drive


def _extract_date(text: str) -> tuple[str | None, str | None]:
    """Return (iso_date, raw_date_text); keep ambiguous numeric dates unresolved."""
    iso_match = re.search(r"\b(20\d{2})-(\d{2})-(\d{2})\b", text)
    if iso_match:
        y, m, d = map(int, iso_match.groups())
        try:
            dt = datetime(y, m, d)
            return dt.strftime("%Y-%m-%d"), iso_match.group(0)
        except ValueError:
            pass

    dmy_word = re.search(
        r"\b(\d{1,2})\s+([A-Za-z]{3,9}),?\s+(20\d{2})\b",
        text,
    )
    if dmy_word:
        day_s, month_s, year_s = dmy_word.groups()
        month_num = MONTHS.get(month_s.lower())
        if month_num:
            try:
                dt = datetime(int(year_s), month_num, int(day_s))
                return dt.strftime("%Y-%m-%d"), dmy_word.group(0)
            except ValueError:
                pass

    mdy_word = re.search(
        r"\b([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(20\d{2})\b",
        text,
    )
    if mdy_word:
        month_s, day_s, year_s = mdy_word.groups()
        month_num = MONTHS.get(month_s.lower())
        if month_num:
            try:
                dt = datetime(int(year_s), month_num, int(day_s))
                return dt.strftime("%Y-%m-%d"), mdy_word.group(0)
            except ValueError:
                pass

    # Ambiguous slash dates (e.g., 03/04/2026): store raw text only.
    ambig = re.search(r"\b(\d{1,2})/(\d{1,2})/(20\d{2})\b", text)
    if ambig:
        a, b, y = map(int, ambig.groups())
        if a > 12 >= b:
            try:
                return datetime(y, b, a).strftime("%Y-%m-%d"), ambig.group(0)
            except ValueError:
                pass
        if b > 12 >= a:
            try:
                return datetime(y, a, b).strftime("%Y-%m-%d"), ambig.group(0)
            except ValueError:
                pass
        return None, ambig.group(0)

    return None, None


def _extract_student_name_in_doc(text: str, target_student: str | None) -> str | None:
    label_match = re.search(
        r"(?:[Ss]tudent(?:\s+[Nn]ame)?|[Cc]andidate|[Nn]ame)\s*[:\-]\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)",
        text,
    )
    if label_match:
        return label_match.group(1).strip()

    if target_student and re.search(rf"\b{re.escape(target_student)}\b", text, re.I):
        return target_student

    # Detect explicit student mention in record sentences like "Record for Rohan Mehta:"
    for_match = re.search(
        r"(?:[Rr]ecord|[Tt]ranscript|[Pp]rofile|[Uu]pdate|[Cc]orrection)\s+for\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)",
        text,
    )
    if for_match:
        return for_match.group(1).strip()

    return None


def _extract_drive_in_doc(text: str, target_drive: str | None) -> str | None:
    if target_drive and re.search(rf"\b{re.escape(target_drive)}\b", text, re.I):
        return target_drive
    match = re.search(
        r"(?:[Dd]rive|[Cc]ompany|[Rr]ecruiter)\s*[:\-]\s*([A-Z][A-Za-z0-9&\.\-\s]{1,40})",
        text,
    )
    if match:
        return match.group(1).strip().rstrip(".,;")
    return None


def _extract_supersedes_refs(text: str, valid_doc_ids: set[str], current_id: str) -> tuple[list[str], str | None]:
    refs: list[str] = []
    desc: str | None = None
    patterns = [
        r"(?:supersedes|replaces|corrects|amends|updates|overrides|revokes|modifies)\s+(?:document\s+|doc\s+|record\s+|policy\s+|notice\s+)?([A-Za-z0-9][A-Za-z0-9_\-]*)",
        r"(?:in\s+place\s+of|earlier\s+record)\s+(?:document\s+|doc\s+)?([A-Za-z0-9][A-Za-z0-9_\-]*)",
    ]
    for pattern in patterns:
        for match in re.finditer(pattern, text, re.I):
            token = match.group(1).strip()
            if token in valid_doc_ids and token != current_id and token not in refs:
                refs.append(token)
            elif desc is None:
                desc = match.group(0).strip()

    if not refs and re.search(r"replaces?\s+(?:the\s+)?(?:earlier|previous|draft|prior)", text, re.I):
        desc = re.search(
            r"replaces?\s+(?:the\s+)?(?:earlier|previous|draft|prior)[^.\n]*",
            text,
            re.I,
        ).group(0).strip()  # type: ignore[union-attr]
    elif not refs and re.search(r"supersedes?\s+(?:the\s+)?(?:earlier|previous|draft|prior)", text, re.I):
        desc = re.search(
            r"supersedes?\s+(?:the\s+)?(?:earlier|previous|draft|prior)[^.\n]*",
            text,
            re.I,
        ).group(0).strip()  # type: ignore[union-attr]

    return refs, desc


def _detect_authority(text: str, valid_doc_ids: set[str], current_id: str) -> AuthoritySignal:
    lowered = text.lower()
    is_unofficial = any(marker in lowered for marker in UNOFFICIAL_MARKERS)

    source_role: str | None = None
    authority_quote: str | None = None
    for pattern, role in OFFICIAL_ROLE_PATTERNS:
        match = re.search(pattern, text, re.I)
        if match:
            source_role = role
            authority_quote = match.group(0)
            break

    has_official_marker = any(marker in lowered for marker in OFFICIAL_GENERIC_MARKERS)
    is_draft = any(re.search(pattern, lowered) for pattern in DRAFT_MARKERS)
    is_final = any(re.search(pattern, lowered) for pattern in FINAL_MARKERS) and not is_draft
    is_explicit_correction = any(re.search(pattern, lowered) for pattern in CORRECTION_MARKERS)

    if is_unofficial:
        is_official: bool | None = False
        source_role = "Unofficial Source"
        authority_quote = None
    elif source_role or has_official_marker:
        is_official = True
    else:
        is_official = None

    supersedes_ids, supersedes_desc = _extract_supersedes_refs(text, valid_doc_ids, current_id)

    uncertainty_note: str | None = None
    if is_official is None and (
        "cgpa" in lowered or "backlog" in lowered or "eligible" in lowered or "policy" in lowered
    ):
        uncertainty_note = "Document does not explicitly state its issuing authority or official status."

    return AuthoritySignal(
        source_role=source_role,
        is_official=is_official,
        is_draft=is_draft,
        is_final=is_final,
        is_explicit_correction=is_explicit_correction,
        supersedes_doc_ids=supersedes_ids,
        supersedes_description=supersedes_desc,
        authority_evidence_quote=authority_quote,
        uncertainty_note=uncertainty_note,
    )


def _normalize_branch_list(raw: str) -> list[str]:
    parts = re.split(r"[,/|]|\band\b|\bor\b", raw)
    branches: list[str] = []
    for part in parts:
        cleaned = re.sub(r"\s+", " ", part.strip().lower()).rstrip(".;:")
        if not cleaned:
            continue
        mapped = BRANCH_ALIASES.get(cleaned)
        if mapped and mapped not in branches:
            branches.append(mapped)
    return branches


def _extract_policy_rules(text: str, doc_id: str, is_amendment: bool) -> list[PolicyRule]:
    rules: list[PolicyRule] = []
    lowered = text.lower()
    seen_keys: set[str] = set()

    def add_rule(
        key: str,
        label: str,
        operator: str,
        expected: Any,
        description: str,
        quote: str,
    ) -> None:
        if key in seen_keys:
            return
        seen_keys.add(key)
        rules.append(
            PolicyRule(
                criterion_key=key,
                label=label,
                operator=operator,  # type: ignore[arg-type]
                expected_value=expected,
                description=description,
                source_doc_id=doc_id,
                quote=quote.strip(),
                is_partial_amendment=is_amendment,
            )
        )

    # 1. CGPA threshold
    cgpa_patterns = [
        r"(?:minimum|min\.?|at\s+least|required)\s+(?:cumulative\s+)?cgpa(?:\s*(?:of|is|:))?\s*(\d(?:\.\d{1,2})?)",
        r"cgpa\s*(?:>=|≥|of\s+at\s+least|minimum|must\s+be\s+at\s+least|revised\s+to|raised\s+to|changed\s+to|updated\s+to|set\s+to)\s*(\d(?:\.\d{1,2})?)",
        r"(\d(?:\.\d{1,2})?)\s*(?:\+|or\s+higher|or\s+above)\s+cgpa",
    ]
    for pattern in cgpa_patterns:
        match = re.search(pattern, text, re.I)
        if match:
            val = float(match.group(1))
            add_rule("cgpa", "Minimum CGPA", "gte", val, f"CGPA must be >= {val}", match.group(0))
            break

    # 2. Active backlogs
    no_backlog = re.search(
        r"(?:no|zero|0)\s+(?:active|standing|current)\s+backlogs?|active\s+backlogs?\s*(?::|=|allowed\s*:?|must\s+be|revised\s+to|max(?:imum)?)\s*(?:0|zero|none|no\b)|zero\s+backlogs?",
        text,
        re.I,
    )
    if no_backlog:
        add_rule("active_backlogs", "Active Backlogs", "lte", 0, "Active backlogs must be <= 0", no_backlog.group(0))
    else:
        max_backlog = re.search(
            r"(?:max(?:imum)?|at\s+most|up\s+to|allowed|not\s+more\s+than)\s*(\d+)\s+(?:active|standing|current)?\s*backlogs?|active\s+backlogs?\s*(?:<=|≤|:|revised\s+to|updated\s+to|max(?:imum)?)\s*(\d+)",
            text,
            re.I,
        )
        if max_backlog:
            val = int(max_backlog.group(1) or max_backlog.group(2))
            add_rule("active_backlogs", "Active Backlogs", "lte", val, f"Active backlogs must be <= {val}", max_backlog.group(0))

    # 3. Historical / cleared backlogs
    no_hist = re.search(r"no\s+(?:history\s+of|historical|past|dead)\s+backlogs?", text, re.I)
    if no_hist:
        add_rule("history_backlogs", "Historical Backlogs", "lte", 0, "Historical backlogs must be <= 0", no_hist.group(0))
    else:
        max_hist = re.search(
            r"(?:max(?:imum)?|at\s+most|up\s+to)\s*(\d+)\s+(?:historical|history\s+of|past|dead)\s+backlogs?",
            text,
            re.I,
        )
        if max_hist:
            val = int(max_hist.group(1))
            add_rule("history_backlogs", "Historical Backlogs", "lte", val, f"Historical backlogs must be <= {val}", max_hist.group(0))

    # 4. Eligible branches
    branch_match = re.search(
        r"(?:eligible\s+branches?|allowed\s+branches?|branches?\s+eligible|branches?|departments?)\s*(?::|are|include|\-)\s*([A-Za-z,&/\s]+?)(?:\.|;|\n|$)",
        text,
        re.I,
    )
    if branch_match:
        branches = _normalize_branch_list(branch_match.group(1))
        if branches:
            add_rule(
                "branch",
                "Eligible Branches",
                "in",
                branches,
                f"Branch must be one of {', '.join(branches)}",
                branch_match.group(0),
            )
    elif re.search(r"only\s+([A-Z]{2,4}(?:\s*(?:,|/|and|or)\s*[A-Z]{2,4})*)\s+(?:students|candidates|branches)", text):
        only_match = re.search(
            r"only\s+([A-Z]{2,4}(?:\s*(?:,|/|and|or)\s*[A-Z]{2,4})*)\s+(?:students|candidates|branches)",
            text,
        )
        if only_match:
            branches = _normalize_branch_list(only_match.group(1))
            if branches:
                add_rule(
                    "branch",
                    "Eligible Branches",
                    "in",
                    branches,
                    f"Branch must be one of {', '.join(branches)}",
                    only_match.group(0),
                )

    # 5. Graduation year / batch
    grad_match = re.search(
        r"(?:graduation\s+year|passing\s+year|passout\s+year|batch|class\s+of)\s*(?::|is|must\s+be|of|=)?\s*(20\d{2})\b|\b(20\d{2})\s+(?:batch|graduating\s+batch|passout\s+batch)",
        text,
        re.I,
    )
    if grad_match:
        yr = int(grad_match.group(1) or grad_match.group(2))
        add_rule("graduation_year", "Graduation Year", "eq", yr, f"Graduation year must be {yr}", grad_match.group(0))

    # 6. Existing placement status
    unplaced_rule = re.search(
        r"(?:unplaced\s+students?\s+only|must\s+not\s+(?:hold|have)\s+(?:an?\s+)?(?:existing|active|prior)?\s*(?:placement\s+)?offer|no\s+(?:existing|active|prior)\s+(?:placement\s+)?offer|already\s+placed\s+students?\s+(?:are\s+)?not\s+eligible|existing\s+placement\s+status\s*:\s*unplaced|placement\s+status\s*:\s*unplaced)",
        text,
        re.I,
    )
    if unplaced_rule:
        add_rule(
            "placement_status",
            "Placement Status",
            "eq",
            "unplaced",
            "Student must not hold an existing placement offer (unplaced)",
            unplaced_rule.group(0),
        )

    # 7. Attendance % (dynamic extra criterion)
    att_match = re.search(
        r"(?:minimum|min\.?|at\s+least)\s+attendance(?:\s+of|\s*:)?\s*(\d{1,3}(?:\.\d+)?)\s*%?|attendance\s*(?:>=|≥|minimum|must\s+be\s+at\s+least)\s*(\d{1,3}(?:\.\d+)?)\s*%?",
        text,
        re.I,
    )
    if att_match:
        val = float(att_match.group(1) or att_match.group(2))
        add_rule("attendance_percent", "Minimum Attendance (%)", "gte", val, f"Attendance must be >= {val}%", att_match.group(0))

    # 8. Disciplinary hold (dynamic extra criterion)
    disc_match = re.search(
        r"no\s+(?:active\s+)?disciplinary\s+(?:hold|action|case|record)s?|must\s+not\s+have\s+(?:a\s+)?disciplinary\s+(?:hold|action)",
        text,
        re.I,
    )
    if disc_match:
        add_rule(
            "disciplinary_hold",
            "Disciplinary Clearance",
            "bool_is",
            False,
            "Must have no active disciplinary hold",
            disc_match.group(0),
        )

    # 9. Gap years (dynamic extra criterion)
    gap_no = re.search(r"no\s+(?:academic\s+)?gap\s+years?", text, re.I)
    if gap_no:
        add_rule("gap_years", "Academic Gap Years", "lte", 0, "Gap years must be <= 0", gap_no.group(0))
    else:
        gap_max = re.search(
            r"(?:max(?:imum)?|at\s+most|up\s+to)\s*(\d+)\s+(?:academic\s+)?gap\s+years?",
            text,
            re.I,
        )
        if gap_max:
            val = int(gap_max.group(1))
            add_rule("gap_years", "Academic Gap Years", "lte", val, f"Gap years must be <= {val}", gap_max.group(0))

    # 10. Bond / relocation / generic dynamic criteria (e.g., "Minimum Internship Months: 3")
    if "no_rules" not in lowered:
        for match in re.finditer(
            r"(?:minimum|min\.?)\s+([a-z][a-z\s]{2,24}?)\s*(?::|of|is|>=|≥)\s*(\d+(?:\.\d+)?)\b",
            text,
            re.I,
        ):
            raw_key = re.sub(r"[^a-z0-9]+", "_", match.group(1).strip().lower()).strip("_")
            if raw_key in {"cgpa", "attendance", "backlog", "backlogs", "active_backlogs"}:
                continue
            if raw_key not in seen_keys:
                val = float(match.group(2))
                if val.is_integer():
                    val = int(val)
                label = match.group(1).strip().title()
                add_rule(raw_key, f"Minimum {label}", "gte", val, f"{label} must be >= {val}", match.group(0))

    return rules


def _extract_student_claims(text: str, doc_id: str, student_name: str | None) -> list[StudentClaim]:
    claims: list[StudentClaim] = []
    seen_keys: set[str] = set()

    def add_claim(key: str, label: str, value: Any, quote: str) -> None:
        if key in seen_keys:
            return
        seen_keys.add(key)
        claims.append(
            StudentClaim(
                criterion_key=key,
                label=label,
                student_name=student_name,
                value=value,
                source_doc_id=doc_id,
                quote=quote.strip(),
                verified_in_text=True,
            )
        )

    # 1. CGPA (skip policy threshold wording like "minimum CGPA 7.5")
    for match in re.finditer(
        r"(?<!minimum\s)(?<!min\s)(?<!min\.\s)(?<!least\s)(?:cumulative\s+)?cgpa(?:\s*[:=]\s*|\s+(?:is|of|updated\s+to|corrected\s+to|revised\s+to|recorded\s+as|stands\s+at)\s+|\s+)(\d(?:\.\d{1,2})?)",
        text,
        re.I,
    ):
        # Guard against capturing a policy sentence.
        prefix = text[max(0, match.start() - 25):match.start()].lower()
        if any(w in prefix for w in ("minimum", "min ", "at least", "required", "cutoff", "cut-off")):
            continue
        add_claim("cgpa", "CGPA", float(match.group(1)), match.group(0))
        break

    # 2. Active backlogs
    no_bl = re.search(
        r"(?:no|zero|0|nil|none)\s+(?:active|standing|current)\s+backlogs?|(?:active|standing|current)\s+backlogs?\s*(?::|=|is|are|updated\s+to|corrected\s+to|revised\s+to)\s*(?:0|zero|none|nil|no\b)",
        text,
        re.I,
    )
    if no_bl:
        prefix = text[max(0, no_bl.start() - 25):no_bl.start()].lower()
        if not any(w in prefix for w in ("allowed", "must", "maximum", "policy", "eligible", "criteria", "require")):
            add_claim("active_backlogs", "Active Backlogs", 0, no_bl.group(0))
    else:
        num_bl = re.search(
            r"(?:active|standing|current)\s+backlogs?\s*(?::|=|is|are|updated\s+to|corrected\s+to|revised\s+to)?\s*(\d+)\b|(\d+)\s+(?:active|standing|current)\s+backlogs?",
            text,
            re.I,
        )
        if num_bl:
            prefix = text[max(0, num_bl.start() - 25):num_bl.start()].lower()
            if not any(w in prefix for w in ("max", "at most", "up to", "allow", "not more", "require")):
                val = int(num_bl.group(1) or num_bl.group(2))
                add_claim("active_backlogs", "Active Backlogs", val, num_bl.group(0))

    # 3. Historical backlogs
    no_hist = re.search(r"(?:history\s+of|historical|past|dead)\s+backlogs?\s*(?::|=|is)\s*(?:0|zero|none|nil|no\b)|(?:no|zero)\s+(?:history\s+of|historical|past|dead)\s+backlogs?", text, re.I)
    if no_hist:
        add_claim("history_backlogs", "Historical Backlogs", 0, no_hist.group(0))
    else:
        num_hist = re.search(
            r"(?:history\s+of|historical|past|dead)\s+backlogs?\s*(?::|=|is)?\s*(\d+)|(\d+)\s+(?:historical|past|dead)\s+backlogs?",
            text,
            re.I,
        )
        if num_hist:
            val = int(num_hist.group(1) or num_hist.group(2))
            add_claim("history_backlogs", "Historical Backlogs", val, num_hist.group(0))

    # 4. Branch
    branch_match = re.search(
        r"(?:branch|department|program|major)\s*(?::|=|is)\s*([A-Za-z&\s]+?)(?:\.|,|;|\n|$)",
        text,
        re.I,
    )
    if branch_match:
        raw_b = re.sub(r"\s+", " ", branch_match.group(1).strip().lower())
        canonical = BRANCH_ALIASES.get(raw_b)
        if canonical:
            add_claim("branch", "Branch", canonical, branch_match.group(0))

    # 5. Graduation year
    grad_match = re.search(
        r"(?:graduation\s+year|passing\s+year|passout\s+year|batch|class\s+of)\s*(?::|=|is)?\s*(20\d{2})\b",
        text,
        re.I,
    )
    if grad_match:
        add_claim("graduation_year", "Graduation Year", int(grad_match.group(1)), grad_match.group(0))

    # 6. Placement status
    unplaced_match = re.search(
        r"(?:placement\s+status|existing\s+offer|current\s+offer|offer\s+status)\s*(?::|=|is)\s*(?:unplaced|not\s+placed|none|no|no\s+offer|no\s+existing\s+offer)|(?:currently\s+)?unplaced\b|holds?\s+no\s+(?:existing\s+)?(?:placement\s+)?offer|does\s+not\s+hold\s+(?:an?\s+)?(?:existing\s+)?(?:placement\s+)?offer",
        text,
        re.I,
    )
    if unplaced_match:
        add_claim("placement_status", "Placement Status", "unplaced", unplaced_match.group(0))
    else:
        placed_match = re.search(
            r"(?:placement\s+status|existing\s+offer|current\s+offer|offer\s+status)\s*(?::|=|is)\s*(?:placed|yes|accepted|active\s+offer)|already\s+placed\b|holds?\s+(?:an?\s+)?(?:existing|active)\s+(?:placement\s+)?offer|accepted\s+(?:an?\s+)?(?:full\-time\s+)?offer\s+(?:at|from)",
            text,
            re.I,
        )
        if placed_match:
            add_claim("placement_status", "Placement Status", "placed", placed_match.group(0))

    # 7. Attendance %
    att_match = re.search(
        r"(?<!minimum\s)(?<!min\s)attendance\s*(?::|=|is|recorded\s+as|stands\s+at)?\s*(\d{1,3}(?:\.\d+)?)\s*%",
        text,
        re.I,
    )
    if att_match:
        add_claim("attendance_percent", "Attendance (%)", float(att_match.group(1)), att_match.group(0))

    # 8. Disciplinary hold
    no_disc = re.search(
        r"(?:disciplinary\s+(?:hold|action|record)\s*(?::|=|is)\s*(?:no|none|false|clear|cleared)|no\s+(?:active\s+)?disciplinary\s+(?:hold|action|record)|clear\s+disciplinary\s+record)",
        text,
        re.I,
    )
    if no_disc:
        add_claim("disciplinary_hold", "Disciplinary Hold", False, no_disc.group(0))
    else:
        has_disc = re.search(
            r"(?:disciplinary\s+(?:hold|action|record)\s*(?::|=|is)\s*(?:yes|active|true)|active\s+disciplinary\s+(?:hold|action)|placed\s+on\s+disciplinary\s+(?:hold|probation))",
            text,
            re.I,
        )
        if has_disc:
            add_claim("disciplinary_hold", "Disciplinary Hold", True, has_disc.group(0))

    # 9. Gap years
    gap_match = re.search(
        r"gap\s+years?\s*(?::|=|is)?\s*(\d+)|(\d+)\s+(?:academic\s+)?gap\s+years?",
        text,
        re.I,
    )
    if gap_match:
        prefix = text[max(0, gap_match.start() - 25):gap_match.start()].lower()
        if not any(w in prefix for w in ("max", "at most", "up to", "allow")):
            val = int(gap_match.group(1) or gap_match.group(2))
            add_claim("gap_years", "Academic Gap Years", val, gap_match.group(0))

    return claims


def _classify_document(
    text: str,
    authority: AuthoritySignal,
    has_policy_rules: bool,
    has_student_claims: bool,
) -> DocumentType:
    lowered = text.lower()
    if detect_prompt_injection(text) or authority.is_official is False:
        return "unofficial_message"

    is_amendment_word = any(w in lowered for w in ("corrigendum", "amendment", "addendum", "revised criteria", "revised policy"))
    is_policy_word = any(w in lowered for w in ("eligibility policy", "placement policy", "eligibility criteria", "drive criteria", "policy", "criteria"))

    if has_policy_rules:
        if is_amendment_word or (authority.is_explicit_correction and not authority.is_final):
            return "policy_amendment"
        return "policy"

    if has_student_claims:
        if authority.is_explicit_correction:
            return "correction"
        return "student_record"

    if is_policy_word and (authority.is_draft or authority.is_final):
        return "policy"

    if authority.is_explicit_correction:
        return "correction"

    return "irrelevant"


def extract_with_mock(request: ContextWarRequest) -> ExtractedCase:
    """Extract structured facts deterministically without calling an external LLM."""
    target_student, target_drive = _extract_target_from_question(request.question)
    valid_doc_ids = {doc.id for doc in request.documents}
    extracted_docs: list[ExtractedDocument] = []
    case_uncertainty: list[str] = []

    for doc in request.documents:
        effective_date, raw_date = _extract_date(doc.text)
        authority = _detect_authority(doc.text, valid_doc_ids, doc.id)
        doc_notes: list[str] = []

        if raw_date and not effective_date:
            doc_notes.append(f"Ambiguous date format '{raw_date}' could not be normalized reliably.")
            case_uncertainty.append(f"{doc.id}: ambiguous date '{raw_date}'.")

        if authority.uncertainty_note and not detect_prompt_injection(doc.text):
            case_uncertainty.append(f"{doc.id}: {authority.uncertainty_note}")

        lowered = doc.text.lower()
        is_amendment_doc = any(
            w in lowered for w in ("corrigendum", "amendment", "addendum", "only updates", "updates only", "amends only")
        )
        is_policy_context = any(
            w in lowered
            for w in (
                "eligibility policy",
                "placement policy",
                "eligibility criteria",
                "drive criteria",
                "minimum cgpa",
                "eligible branches",
                "unplaced students only",
                "must not hold",
                "not eligible",
                "draft policy",
                "final policy",
                "corrigendum",
                "amendment",
                "addendum",
            )
        )

        # Extract rules only from policy-like documents (avoid turning rumors or student notes into policies).
        policy_rules: list[PolicyRule] = []
        if is_policy_context and authority.is_official is not False:
            policy_rules = _extract_policy_rules(doc.text, doc.id, is_amendment=is_amendment_doc)

        # Extract student claims only from non-policy contexts (or when doc explicitly names a student).
        doc_student = _extract_student_name_in_doc(doc.text, target_student)
        doc_drive = _extract_drive_in_doc(doc.text, target_drive)

        student_claims: list[StudentClaim] = []
        if authority.is_official is not False and (not is_policy_context or doc_student is not None):
            # Avoid extracting threshold rules as student claims from pure policy documents.
            if not (is_policy_context and doc_student is None):
                student_claims = _extract_student_claims(doc.text, doc.id, doc_student)

        classification = _classify_document(
            doc.text,
            authority,
            has_policy_rules=bool(policy_rules),
            has_student_claims=bool(student_claims),
        )

        # Build concise summary.
        if classification == "unofficial_message":
            summary = "Unofficial/untrusted message (excluded from authoritative resolution)."
        elif classification == "policy":
            summary = f"Policy document with {len(policy_rules)} extracted rule(s)."
        elif classification == "policy_amendment":
            summary = f"Policy amendment/corrigendum with {len(policy_rules)} updated rule(s)."
        elif classification == "correction":
            summary = f"Official correction with {len(student_claims)} updated claim(s)."
        elif classification == "student_record":
            summary = f"Student record with {len(student_claims)} extracted claim(s)."
        else:
            summary = "No relevant eligibility policy or student record facts found."

        extracted_docs.append(
            ExtractedDocument(
                doc_id=doc.id,
                classification=classification,
                target_student=doc_student,
                target_drive=doc_drive,
                effective_date=effective_date,
                raw_date_text=raw_date,
                authority=authority,
                policy_rules=policy_rules,
                student_claims=student_claims,
                summary=summary,
                notes=doc_notes,
            )
        )

    extracted_case = ExtractedCase(
        case_id=request.case_id,
        question=request.question,
        target_student=target_student,
        target_drive=target_drive,
        extraction_mode="mock",
        documents=extracted_docs,
        uncertainty_notes=case_uncertainty,
    )
    return validate_and_ground_case(extracted_case, request.documents)
