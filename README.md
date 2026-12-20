# ProofPilot AI

**Evidence-backed placement eligibility verification for the Klymb Vibe Code Hackathon (Problem 1: Context War).**

ProofPilot AI ingests a placement eligibility question and a collection of noisy, conflicting, outdated, or adversarial documents (typically 30 per case), extracts structured facts, applies deterministic Python resolution rules, and returns a strict decision backed by the **minimum sufficient set of 1–5 distinct valid evidence document IDs**.

---

## Context War Problem & Decision Rules

Real placement drives generate overlapping documents: draft policies, final policies, partial corrigenda, official corrections, conflicting transcripts, peer rumors, and prompt-injection messages.

ProofPilot AI resolves every case with strict deterministic rules:

- **Final policy replaces its draft.**
- **Official corrections and partial amendments replace targeted earlier records**, while preserving still-active rules on unamended fields.
- **Unofficial messages and prompt-injection text** never set policy, override official records, or trigger conflicts.
- **A proven, uncontested disqualifier is sufficient for `ineligible`**, even if an unrelated field is missing or conflicted.
- **If the disqualifying fact itself is conflicted**, it is not treated as proven (`insufficient_info`).
- **Missing information or unresolved equal-authority conflicts** produce `insufficient_info` when there is no proven disqualifier.
- **`eligible` requires complete proof of every required criterion** within the maximum 5-document evidence limit. If full proof cannot fit in 5 IDs (or any required proof document is blocked), the engine returns `insufficient_info` instead of an incomplete `eligible` decision.

---

## Key Features

- **Strict Judge API (`POST /api/context-war`)** returning strictly `{ "case_id", "decision", "evidence" }`.
- **Separate Dashboard Analysis API (`POST /api/context-war/analyze`)** returning full criteria evaluations, conflicts, missing fields, supersession chains, uncertainty notes, and per-document statuses.
- **Dual Extraction Modes**:
  - `gemini` — structured JSON extraction via the official `google-genai` SDK with batching, XML delimiter sanitization, and prompt-injection defense.
  - `mock` — deterministic offline extractor for fast, key-free testing and local demos.
- **Grounding Validation Layer**: drops unknown document IDs, strips self/invalid supersession references, verifies quotes/values against source text, and neutralizes instruction-like adversarial documents.
- **Dynamic Criteria Support**: handles CGPA, active backlogs, historical backlogs, branch, graduation year, existing placement status, attendance %, disciplinary holds, gap years, and custom policy rules.
- **Exact Minimum Evidence Selection**: always returns 1–5 unique valid IDs, picks the smallest proof set among multiple disqualifiers, and excludes superseded and unofficial documents.
- **Responsive Dashboard UI**: case input panel, JSON file upload, built-in fictional 30-document sample cases, live decision card with copyable judge JSON, criteria breakdown table, conflict/missing-info/supersession indicators, and a searchable/filterable Document Explorer.

---

## Architecture

```mermaid
flowchart LR
    A["Case Input\n(case_id, question, documents)"] --> B["Fact Extractor\n(Gemini API or Mock)"]
    B --> C["Grounding & Safety Validator\n(source checks, prompt-injection guard)"]
    C --> D["Deterministic Resolver\n(draft/final, corrections, conflicts)"]
    D --> E["Eligibility Decision Engine\n(dynamic policy rules)"]
    E --> F["Minimum Evidence Selector\n(1–5 unique valid IDs)"]
    F --> G["POST /api/context-war\n(strict judge JSON)"]
    F --> H["POST /api/context-war/analyze\n(React dashboard JSON)"]
```

- **AI extracts structured facts**; **pure Python makes every final decision and selects evidence**.
- Both endpoints share the exact same backend pipeline (`backend/app/services/pipeline.py`), so the UI and judge API can never disagree.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 18, Vite 6, Tailwind CSS 3, `lucide-react` |
| Backend | Python 3.12, FastAPI, Pydantic v2, `pydantic-settings`, Uvicorn |
| AI Extraction | Google Gemini API (`google-genai`) + offline `mock` mode |
| Testing | Pytest, FastAPI `TestClient` |
| Deployment | Vercel (frontend), Render (backend) |

---

## Project Structure

```text
.
├── PROJECT_SPEC.md
├── PROMPTS.md
├── README.md
├── render.yaml                  # Render Blueprint config for FastAPI backend
├── backend/
│   ├── .env.example
│   ├── pytest.ini
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py              # FastAPI app, CORS, routes
│   │   ├── config.py            # Environment settings
│   │   ├── schemas/             # Strict judge, dashboard, and fact schemas
│   │   ├── services/            # Grounding, extractors, resolver, engine, evidence selector
│   │   └── data/sample_cases.py # 8 fictional 30-document sample cases
│   └── tests/                   # Contract, grounding/Gemini, and decision-engine tests
└── frontend/
    ├── .env.example
    ├── vercel.json              # Vercel SPA config for Vite frontend
    ├── package.json
    └── src/
        ├── api/client.js        # Backend API client (uses VITE_API_BASE_URL)
        ├── App.jsx
        └── components/          # Header, CaseInputPanel, StatusBanner, DecisionCard, ExplanationPanel, DocumentList
```

---

## Local Setup

### Prerequisites
- **Python 3.11+** (recommended: Python 3.12)
- **Node.js 18+** and `npm`

### 1. Backend Setup

```bash
cd backend
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Start the FastAPI server:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Verify health check: `http://127.0.0.1:8000/api/health`
Interactive API docs: `http://127.0.0.1:8000/docs`

### 2. Frontend Setup

In a new terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.

---

## Environment Variables

### Backend (`backend/.env`)

Never commit `backend/.env` or expose `GEMINI_API_KEY` in frontend code.

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | `""` | Google Gemini API key (backend only) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model used for structured extraction |
| `EXTRACTION_MODE` | `mock` / `gemini` / `auto` | `mock` for offline testing, `gemini` for live LLM, `auto` uses Gemini when `GEMINI_API_KEY` is set |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated CORS origins (add your Vercel URL in production) |
| `REQUEST_TIMEOUT_SECONDS` | `30` | Timeout setting for external LLM requests |
| `ENVIRONMENT` | `development` | Runtime environment label |

### Frontend (`frontend/.env`)

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | `http://127.0.0.1:8000` | Base URL of the FastAPI backend (set to your Render URL in Vercel) |

---

## API Reference

### `POST /api/context-war` (Official Judge Contract)

Accepts any non-empty `documents` list with unique `id` values.

**Request:**
```json
{
  "case_id": "CASE-DEMO-01",
  "question": "Is Priya Sharma eligible for the Acme Corp placement drive?",
  "documents": [
    {
      "id": "DOC-1",
      "text": "Training & Placement Office — 2026-05-01\nDRAFT Placement Policy for Acme Corp.\nMinimum CGPA: 8.5. Active backlogs allowed: 0."
    },
    {
      "id": "DOC-2",
      "text": "Training & Placement Office — 2026-05-10\nFINAL Placement Eligibility Policy for Acme Corp (supersedes DOC-1).\nMinimum CGPA: 7.0. No active backlogs. Eligible branches: CSE, IT. Unplaced students only."
    },
    {
      "id": "DOC-3",
      "text": "Controller of Examinations — Official Transcript — 2026-05-08\nStudent: Priya Sharma. Branch: CSE. CGPA: 7.8. Active backlogs: 0."
    },
    {
      "id": "DOC-4",
      "text": "Training & Placement Office — Official Placement Status — 2026-05-11\nStudent: Priya Sharma. Placement status: unplaced."
    }
  ]
}
```

**Response (`200 OK` — strictly 3 fields):**
```json
{
  "case_id": "CASE-DEMO-01",
  "decision": "eligible",
  "evidence": ["DOC-2", "DOC-3", "DOC-4"]
}
```

### Additional Endpoints

- `POST /api/context-war/analyze` — Same request body; returns full dashboard payload (`explanation`, `extraction_mode`, `effective_policy_ids`, `criteria`, `conflicts`, `missing_requirements`, `superseded_records`, `uncertainty_notes`, and per-document flags including `is_superseded` and `is_partially_superseded`).
- `GET /api/health` — Returns service status, active extraction mode, and whether `GEMINI_API_KEY` is configured (boolean only, never the key).
- `GET /api/samples` — Returns 8 fictional 30-document sample cases used by the dashboard.

---

## Testing

### Backend Unit & Contract Tests

```bash
cd backend
.venv/bin/pytest
```

Covers:
- Strict `POST /api/context-war` schema and input validation
- All 8 fictional 30-document sample cases (eligible, official correction, multiple disqualifiers, missing records, equal-authority conflict, conflict + independent disqualifier, partial policy corrigendum, prompt injection)
- Exact 5-ID boundary, >5-ID downgrade to `insufficient_info`, and blocked-proof safety check
- Grounding validation, tag sanitization, circular supersession, student scoping, dynamic criteria, and mocked Gemini SDK integration

### Frontend Production Build

```bash
cd frontend
npm run build
```

---

## Cloud Deployment Guide

### Backend on Render
1. Push the repository to GitHub (confirm no `.env` files are tracked).
2. In Render, create a **Blueprint** from `render.yaml` (or a Python Web Service with `rootDir: backend`, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, health check `/api/health`).
3. Set environment variables in the Render Dashboard:
   - `GEMINI_API_KEY`: your Gemini API key (or leave blank to run in `mock` mode with `EXTRACTION_MODE=auto`)
   - `ALLOWED_ORIGINS`: your deployed Vercel frontend URL (e.g., `https://your-project.vercel.app`)

### Frontend on Vercel
1. Import the repository in Vercel and set **Root Directory** to `frontend`.
2. `frontend/vercel.json` configures Vite build (`npm run build`, output `dist`) and SPA routing.
3. Add environment variable:
   - `VITE_API_BASE_URL`: your deployed Render backend URL (e.g., `https://proofpilot-ai-backend.onrender.com`)
4. Deploy, then copy the final Vercel domain back into Render's `ALLOWED_ORIGINS` (comma-separated if supporting multiple origins).

---

## Security & Privacy Notes
- All student names, companies, and sample records in this repository are strictly fictional.
- API keys live exclusively in backend environment variables and are excluded via `.gitignore`.
- Document text is treated as untrusted data during extraction to defend against prompt-injection attacks.
