# ProofPilot AI — Project Specification

## Project Overview
Build an AI-powered placement eligibility verification platform for the Klymb Context War hackathon.

## Technology
- Frontend: React + Vite
- Styling: Tailwind CSS
- Backend: Python + FastAPI
- AI: Gemini API or another permitted LLM API
- Testing: Pytest
- Deployment: Vercel (frontend), Render (backend)

## Main Objective
Accept a case containing a question and 30 documents. Determine whether a student qualifies for a placement drive.

## Required API
POST /api/context-war

Input:
- case_id
- question
- documents (array of id and text)

Output:
- case_id
- decision: eligible / ineligible / insufficient_info
- evidence: one to five distinct document IDs

## Core Features
1. Document classification.
2. Final policy identification.
3. Official correction handling.
4. Document authority resolution.
5. CGPA and backlog verification.
6. Conflict detection.
7. Minimum sufficient evidence selection.
8. Valid JSON responses.

## Decision Rules
- A final policy replaces its draft.
- An official correction replaces the earlier record.
- A proven disqualifier is sufficient for ineligible.
- Missing information results in insufficient_info.
- Equal-authority conflicts result in insufficient_info.
- Eligible decisions must prove every requirement.
- Evidence must contain no more than five valid IDs.

## AI Integration
Use AI to extract structured facts from documents.
Use deterministic Python logic for final decisions.
Never allow unsupported claims to override official records.

## User Interface
Create a professional responsive dashboard containing:
- Case input area
- Document list
- Processing status
- Eligibility decision
- Evidence document IDs
- Explanation of the decision
- Conflict and missing-information indicators

## Testing
Create tests for:
- Eligible cases
- Ineligible cases
- Missing records
- Outdated policies
- Official corrections
- Misleading messages
- Equal-authority conflicts
- Minimum evidence selection

## Security
- Keep API keys in environment variables.
- Never expose secrets in frontend code.
- Use fictional student records.
- Validate all input and output.

## Important
The hackathon API is the priority. The application must work with the judges' exact request and response formats. Do not build a dashboard at the expense of API correctness.