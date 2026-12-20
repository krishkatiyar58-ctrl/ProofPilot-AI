import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, ArrowRight, Sparkles, Database } from "lucide-react";
import {
  analyzeCase,
  fetchHealth,
  fetchSampleCases,
  getApiBaseUrl,
} from "./api/client.js";
import Header from "./components/Header.jsx";
import HeroSection from "./components/HeroSection.jsx";
import ProcessSection from "./components/ProcessSection.jsx";
import CaseInputPanel from "./components/CaseInputPanel.jsx";
import StatusBanner from "./components/StatusBanner.jsx";
import DecisionCard from "./components/DecisionCard.jsx";
import ExplanationPanel from "./components/ExplanationPanel.jsx";
import DocumentList from "./components/DocumentList.jsx";
import ApiDetailsSection from "./components/ApiDetailsSection.jsx";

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

  const scrollToWorkspace = useCallback(() => {
    const el = document.getElementById("workspace");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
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
        `Verified ${data.case_id} via ${data.extraction_mode.toUpperCase()} mode — ${data.decision} (${data.evidence.length}/5 evidence IDs).`
      );
    } catch (err) {
      setStatus("error");
      setStatusMessage(
        err.message ||
          `Could not reach the backend at ${apiBaseUrl}. Verify FastAPI is running.`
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

  const isGemini = health?.extraction_mode === "gemini";

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F5] text-navy-900">
      <Header
        health={health}
        healthError={healthError}
        apiBaseUrl={apiBaseUrl}
        onStartVerification={scrollToWorkspace}
      />

      <HeroSection onStartVerification={scrollToWorkspace} />

      <ProcessSection />

      {/* Live Verification Workspace */}
      <section
        id="workspace"
        className="scroll-mt-20 bg-[#FAF8F5] py-16 sm:py-20"
      >
        <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
          <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
                Interactive Workspace
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
                Verify a placement case live
              </h2>
              <p className="mt-2.5 text-base leading-relaxed text-ink-secondary">
                Select one of the fictional 30-document sample cases or upload your own JSON payload to run the real FastAPI engine.
              </p>
            </div>

            {health?.status === "ok" && (
              <div className="flex items-center gap-2 rounded-xl border border-ivory-300 bg-white px-4 py-2.5 shadow-soft">
                {isGemini ? (
                  <Sparkles className="h-4 w-4 text-cobalt-700" />
                ) : (
                  <Database className="h-4 w-4 text-ink-secondary" />
                )}
                <span className="text-xs font-medium text-ink-secondary">
                  Extraction Mode:{" "}
                  <strong className="font-bold uppercase text-navy-900">
                    {health.extraction_mode}
                  </strong>
                </span>
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
            {/* Left Column: Case Input */}
            <div className="lg:sticky lg:top-24 lg:col-span-5 xl:col-span-4">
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

            {/* Right Column: Verdict, Evidence, Breakdown & Explorer */}
            <div className="space-y-6 lg:col-span-7 xl:col-span-8">
              <StatusBanner
                status={status}
                message={statusMessage}
                extractionMode={health?.extraction_mode}
                onDismiss={() => setStatus("idle")}
              />

              {!result && status !== "loading" && (
                <div className="rounded-2xl border border-ivory-300 bg-white p-7 shadow-soft sm:p-10">
                  <p className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
                    Ready to Verify
                  </p>
                  <h3 className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900">
                    Run a case to reveal the decision and exact proof chain.
                  </h3>
                  <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-secondary">
                    You will see the final verdict, cited evidence record cards, copyable strict judge JSON, dynamic eligibility criteria table, conflicts, missing fields, document lineage, and a full searchable Document Explorer.
                  </p>

                  {samples.length > 0 && (
                    <div className="mt-7 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-cobalt-200 bg-cobalt-50 px-5 py-4">
                      <p className="text-sm font-medium text-navy-900">
                        <strong className="font-bold">
                          {samples.length} fictional sample cases
                        </strong>{" "}
                        loaded and ready to run.
                      </p>
                      <button
                        type="button"
                        onClick={handleVerify}
                        className="inline-flex items-center gap-2 rounded-xl bg-cobalt-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-cobalt-800"
                      >
                        Run Selected Case
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {result && (
                <>
                  <DecisionCard
                    result={result}
                    rawDocumentsById={rawDocumentsById}
                    onSelectEvidenceDoc={handleFocusDoc}
                  />
                  <ExplanationPanel
                    result={result}
                    onSelectDoc={handleFocusDoc}
                  />
                  <DocumentList
                    documents={result.documents}
                    effectivePolicyIds={result.effective_policy_ids}
                    rawDocumentsById={rawDocumentsById}
                    focusedDocId={focusedDocId}
                    onClearFocus={handleClearFocus}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <ApiDetailsSection apiBaseUrl={apiBaseUrl} />

      <footer className="border-t border-ivory-300 bg-[#FAF8F5] py-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 text-sm text-ink-secondary sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-cobalt-700" />
            <strong className="font-display font-bold text-navy-900">
              ProofPilot AI
            </strong>
            <span>·</span>
            Klymb Vibe Code Hackathon (Problem 1: Context War)
          </span>
          <span className="text-xs font-medium text-ink-muted">
            Fictional sample data only · Strict deterministic verdict engine
          </span>
        </div>
      </footer>
    </div>
  );
}
