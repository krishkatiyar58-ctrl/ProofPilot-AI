# ProofPilot AI — AI-Assisted Development Prompts & Workflow

This document summarizes the structured, phase-by-phase AI-assisted engineering workflow used to build ProofPilot AI for the Klymb Vibe Code Hackathon (Problem 1: Context War). No private credentials, personal identifiers, or local secrets are included.

---

## Workflow Principles

1. **Specification first**: Read and analyze `PROJECT_SPEC.md`, list ambiguities, and confirm design decisions before writing code.
2. **Backend correctness before UI**: Build and verify the strict judge API contract and deterministic decision engine before building the React dashboard.
3. **AI extracts, Python decides**: Use Gemini only for structured fact extraction with grounding validation; keep all resolution, eligibility evaluation, and evidence selection in deterministic Python.
4. **Incremental verification**: Run automated tests, live HTTP checks, and production builds after each phase, fixing confirmed bugs before moving on.
5. **Security by default**: Keep all API keys in backend environment variables, defend against prompt injection in untrusted documents, and use strictly fictional student data.

---

## Major Prompts by Phase

### Phase 0 — Specification Review & Architecture Plan
> Read the complete `PROJECT_SPEC.md`, inspect the workspace, identify gaps or ambiguities, and propose a beginner-friendly implementation plan using React + Vite + Tailwind CSS and Python + FastAPI. Do not modify files yet. Prioritize decision-engine correctness and exact minimum evidence selection.

**Key outcomes:**
- Separated `POST /api/context-war` (strict judge contract) from `POST /api/context-war/analyze` (dashboard payload).
- Identified edge cases: authority hierarchy gaps, partial policy corrigenda, equal-authority conflicts alongside independent disqualifiers, and >5 evidence requirements.
- Confirmed Python 3.11+ runtime requirement before writing backend code.

---

### Phase 1 — Backend Foundation & Strict Schemas
> Proceed with Phase 1 using Python 3.12. Create the backend structure, Pydantic schemas, environment configuration, and FastAPI app in a virtual environment. Verify the health endpoint before starting frontend work.

**Key outcomes:**
- Created strict `ContextWarResponse` (`extra="forbid"`, 1–5 distinct valid IDs), flexible `ContextWarRequest` (any non-empty document list), dynamic `PolicyRule` / `StudentClaim` schemas, and `AuthoritySignal` without rigid hardcoded rankings.
- Installed dependencies in `backend/.venv`, verified `GET /api/health`, and passed initial contract tests.

---

### Phase 2 — Fact Extraction (Gemini + Offline Mock + Grounding)
> Build Gemini-powered structured extraction and a deterministic mock extraction mode. Classify documents, extract policy/student facts, capture corrections/supersession refs and authority clues, defend against prompt injection, and validate extracted facts against source document text and IDs.

**Key outcomes:**
- Built `grounding.py`, `mock_extractor.py`, and `gemini_extractor.py`.
- Added XML closing-tag sanitization, adversarial prompt-injection detection, and post-extraction value/quote verification.
- Switched Gemini wire schemas to typed unions (`str | float | int | bool | list[str]`) after schema inspection flagged untyped `Any` fields.

---

### Phase 3 — Deterministic Resolver, Decision Engine & Evidence Selector
> Implement authority/document resolution, final over draft policy, official corrections over earlier records, equal-authority conflict detection, dynamic eligibility criteria, and minimum sufficient evidence selection (1–5 unique valid IDs). Create fictional 30-document sample cases and run pytest.

**Key outcomes:**
- Built `resolver.py`, `decision_engine.py`, `evidence_selector.py`, `pipeline.py`, and 8 fictional 30-document benchmark cases.
- Fixed regex colon-matching and student-name case-sensitivity issues uncovered by the test suite.

---

### Phase 3.1 — Evidence Completeness Hardening
> Do not return `eligible` if the selected evidence does not prove every required eligibility criterion. If complete proof cannot fit within the maximum 5 evidence IDs, return `insufficient_info`. Add tests for exactly 5 IDs, more than 5 IDs, and blocked proof documents.

**Key outcomes:**
- Hardened `evidence_selector.py` to downgrade incomplete `eligible` outcomes to `insufficient_info` with an accurate explanation and uncertainty note.
- Expanded pytest coverage to 41 passing tests.

---

### Phase 4 — Frontend Dashboard (React + Vite + Tailwind CSS)
> Build a polished, responsive AI decision-support dashboard connected to `POST /api/context-war/analyze` via `VITE_API_BASE_URL`. Include case input, JSON upload, built-in sample cases, decision banner, copyable strict judge JSON, criteria breakdown, conflict/missing-info/supersession indicators, and a searchable/filterable document explorer.

**Key outcomes:**
- Built modular components (`Header`, `CaseInputPanel`, `StatusBanner`, `DecisionCard`, `ExplanationPanel`, `DocumentList`) with zero hardcoded decision logic and zero frontend API keys.
- Verified Vite production build, CORS headers, and live frontend-to-backend API round-trips.

---

### Phase 5 — Functional QA & Bug Fixes
> Test all 8 built-in fictional sample cases through the actual backend API. Compare expected vs. actual decisions, verify strict response keys and evidence relevance, check for duplicate supersession entries and display issues, and fix only confirmed bugs.

**Key outcomes:**
- Verified 8/8 sample cases matched expected decisions with valid minimal evidence and strict JSON keys.
- Fixed duplicate supersession records in `resolver.py` by deduplicating on `(superseded_doc_id, replaced_by_doc_id)`.
- Suppressed misleading `"authority unclear"` uncertainty notes on neutralized prompt-injection documents in `mock_extractor.py`.

---

### Phase 6 — GitHub & Cloud Deployment Preparation
> Prepare ProofPilot AI for GitHub, Render (backend), and Vercel (frontend): write `README.md` and `PROMPTS.md`, add `render.yaml` and `frontend/vercel.json`, review `.gitignore` and CORS/env configuration, fix the partial supersession badge so partially updated documents are not shown as fully superseded, and re-run all tests and the production build.
