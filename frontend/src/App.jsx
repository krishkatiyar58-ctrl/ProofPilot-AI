import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, FileSearch } from "lucide-react";
import {
  analyzeCase,
  fetchHealth,
  fetchSampleCases,
  getApiBaseUrl,
} from "./api/client.js";
import Header from "./components/Header.jsx";
import CaseInputPanel from "./components/CaseInputPanel.jsx";
import StatusBanner from "./components/StatusBanner.jsx";
import DecisionCard from "./components/DecisionCard.jsx";
import ExplanationPanel from "./components/ExplanationPanel.jsx";
import DocumentList from "./components/DocumentList.jsx";

export default function App() {
  const apiBaseUrl = getApiBaseUrl();

  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState("");
  const [samples, setSamples] = useState([]);
  const [samplesLoading, setSamplesLoading] = useState(true);

  const [selectedSampleId, setSelectedSampleId] = useState("");
  const [caseId, setCaseId] = useState("");
  const [question, setQuestion] = useState("");
  const [documentsText, setDocumentsText] = useState("[]");

  const [inputError, setInputError] = useState("");
  const [status, setStatus] = useState("idle"); // idle | loading | success | error
  const [statusMessage, setStatusMessage] = useState("");
  const [result, setResult] = useState(null);
  const [lastSubmittedDocs, setLastSubmittedDocs] = useState([]);
  const [focusedDocId, setFocusedDocId] = useState(null);

  useEffect(() => {
    let active = true;

    async function loadInitialData() {
      try {
        const healthData = await fetchHealth();
        if (!active) return;
        setHealth(healthData);
        setHealthError("");
      } catch (err) {
        if (!active) return;
        setHealth(null);
        setHealthError(err.message || "Unable to reach backend API.");
      }

      try {
        const sampleData = await fetchSampleCases();
        if (!active) return;
        setSamples(sampleData);
        if (sampleData.length > 0) {
          const first = sampleData[0].payload;
          setSelectedSampleId(first.case_id);
          setCaseId(first.case_id);
          setQuestion(first.question);
          setDocumentsText(JSON.stringify(first.documents, null, 2));
        }
      } catch {
        if (!active) return;
        setSamples([]);
      } finally {
        if (active) setSamplesLoading(false);
      }
    }

    loadInitialData();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectSample = (sampleCaseId) => {
    setSelectedSampleId(sampleCaseId);
    setInputError("");
    const found = samples.find((s) => s.payload.case_id === sampleCaseId);
    if (!found) return;
    setCaseId(found.payload.case_id);
    setQuestion(found.payload.question);
    setDocumentsText(JSON.stringify(found.payload.documents, null, 2));
    setResult(null);
    setStatus("idle");
    setStatusMessage("");
  };

  const handleReset = () => {
    setSelectedSampleId("");
    setCaseId("");
    setQuestion("");
    setDocumentsText("[]");
    setInputError("");
    setResult(null);
    setLastSubmittedDocs([]);
    setStatus("idle");
    setStatusMessage("");
  };

  const handleVerify = async () => {
    setInputError("");
    setFocusedDocId(null);

    const trimmedCaseId = caseId.trim();
    const trimmedQuestion = question.trim();
    if (!trimmedCaseId) {
      setInputError("Please enter a Case ID.");
      return;
    }
    if (!trimmedQuestion) {
      setInputError("Please enter a placement eligibility question.");
      return;
    }

    let documents;
    try {
      documents = JSON.parse(documentsText);
    } catch {
      setInputError("Documents field contains invalid JSON.");
      return;
    }

    if (!Array.isArray(documents) || documents.length === 0) {
      setInputError("Documents must be a non-empty JSON array of { id, text } objects.");
      return;
    }

    const payload = {
      case_id: trimmedCaseId,
      question: trimmedQuestion,
      documents,
    };

    setStatus("loading");
    setStatusMessage("");
    setResult(null);

    try {
      const data = await analyzeCase(payload);
      setResult(data);
      setLastSubmittedDocs(documents);
      setStatus("success");
      setStatusMessage(
        `Verified ${data.case_id} — decision: ${data.decision} (${data.evidence.length} evidence doc${data.evidence.length === 1 ? "" : "s"}).`
      );
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err.message ||
          `Could not reach the backend at ${apiBaseUrl}. Ensure FastAPI is running.`
      );
    }
  };

  const rawDocumentsById = useMemo(() => {
    const map = {};
    for (const doc of lastSubmittedDocs) {
      if (doc && typeof doc.id === "string") {
        map[doc.id] = typeof doc.text === "string" ? doc.text : "";
      }
    }
    return map;
  }, [lastSubmittedDocs]);

  const handleFocusDoc = useCallback((docId) => {
    setFocusedDocId(docId);
  }, []);

  const handleClearFocus = useCallback(() => {
    setFocusedDocId(null);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        health={health}
        healthError={healthError}
        apiBaseUrl={apiBaseUrl}
      />

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Case Input */}
          <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
            <CaseInputPanel
              caseId={caseId}
              setCaseId={setCaseId}
              question={question}
              setQuestion={setQuestion}
              documentsText={documentsText}
              setDocumentsText={setDocumentsText}
              samples={samples}
              samplesLoading={samplesLoading}
              selectedSampleId={selectedSampleId}
              onSelectSample={handleSelectSample}
              onVerify={handleVerify}
              onReset={handleReset}
              isSubmitting={status === "loading"}
              inputError={inputError}
            />
          </div>

          {/* Right Column: Live Verification Output */}
          <div className="space-y-6 lg:col-span-7 xl:col-span-8">
            <StatusBanner
              status={status}
              message={statusMessage}
              onDismiss={() => setStatus("idle")}
            />

            {!result && status !== "loading" && (
              <section className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center shadow-soft">
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                  <FileSearch className="h-7 w-7" />
                </div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Ready to verify placement eligibility
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-500">
                  Choose a fictional 30-document case or upload your own JSON, then click{" "}
                  <strong className="font-semibold text-slate-700">Verify Eligibility</strong>{" "}
                  to run the FastAPI Context War decision engine.
                </p>
                <div className="mt-6 flex flex-wrap justify-center gap-2 text-[11px] font-medium text-slate-600">
                  <span className="rounded-full bg-slate-100 px-3 py-1">
                    Draft vs Final Policy
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1">
                    Official Corrections
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1">
                    Equal-Authority Conflicts
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1">
                    Minimum Evidence (1–5)
                  </span>
                </div>
              </section>
            )}

            {result && (
              <>
                <DecisionCard
                  result={result}
                  onSelectEvidenceDoc={handleFocusDoc}
                />
                <ExplanationPanel
                  result={result}
                  onSelectDoc={handleFocusDoc}
                />
                <DocumentList
                  documents={result.documents}
                  rawDocumentsById={rawDocumentsById}
                  focusedDocId={focusedDocId}
                  onClearFocus={handleClearFocus}
                />
              </>
            )}
          </div>
        </div>
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white/60 py-4">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-indigo-600" />
            ProofPilot AI — Klymb Vibe Code Hackathon (Problem 1: Context War)
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            API: {apiBaseUrl}
          </span>
        </div>
      </footer>
    </div>
  );
}
