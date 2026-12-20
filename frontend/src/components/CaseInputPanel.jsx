import { useRef, useState } from "react";
import {
  Play,
  Upload,
  Sparkles,
  FileJson,
  Loader2,
  RotateCcw,
} from "lucide-react";

function decisionTagClass(expected) {
  if (expected === "eligible") {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (expected === "ineligible") {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-amber-50 text-amber-700 border-amber-200";
}

export default function CaseInputPanel({
  caseId,
  setCaseId,
  question,
  setQuestion,
  documentsText,
  setDocumentsText,
  samples,
  samplesLoading,
  selectedSampleId,
  onSelectSample,
  onVerify,
  onReset,
  isSubmitting,
  inputError,
}) {
  const fileInputRef = useRef(null);
  const [uploadNotice, setUploadNotice] = useState("");
  const [uploadError, setUploadError] = useState("");

  let parsedCount = null;
  let jsonValid = true;
  if (documentsText.trim()) {
    try {
      const parsed = JSON.parse(documentsText);
      if (Array.isArray(parsed)) {
        parsedCount = parsed.length;
      } else {
        jsonValid = false;
      }
    } catch {
      jsonValid = false;
    }
  } else {
    parsedCount = 0;
  }

  const handleFileUpload = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError("");
    setUploadNotice("");

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed)) {
          setDocumentsText(JSON.stringify(parsed, null, 2));
          setUploadNotice(`Loaded ${parsed.length} document(s) from ${file.name}.`);
        } else if (parsed && typeof parsed === "object" && Array.isArray(parsed.documents)) {
          if (typeof parsed.case_id === "string") setCaseId(parsed.case_id);
          if (typeof parsed.question === "string") setQuestion(parsed.question);
          setDocumentsText(JSON.stringify(parsed.documents, null, 2));
          setUploadNotice(
            `Loaded case "${parsed.case_id || file.name}" with ${parsed.documents.length} document(s).`
          );
        } else {
          setUploadError(
            "JSON must be either a case object { case_id, question, documents } or a documents array."
          );
        }
      } catch {
        setUploadError(`Could not parse JSON in ${file.name}.`);
      }
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  const selectedSample = samples.find(
    (s) => s.payload.case_id === selectedSampleId
  );

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Case Input</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Load a fictional sample case, upload a JSON file, or paste your own documents.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
          >
            <Upload className="h-3.5 w-3.5" />
            Upload JSON
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear
          </button>
        </div>
      </div>

      {/* Fictional Sample Cases Selector */}
      <div className="mb-4 rounded-xl border border-indigo-100 bg-indigo-50/50 p-3.5">
        <label
          htmlFor="sample-select"
          className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-indigo-900"
        >
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          Built-in Fictional Sample Cases (from Backend)
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            id="sample-select"
            value={selectedSampleId}
            onChange={(e) => onSelectSample(e.target.value)}
            disabled={samplesLoading || samples.length === 0}
            className="w-full rounded-lg border border-indigo-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 shadow-sm outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100"
          >
            <option value="">
              {samplesLoading
                ? "Loading sample cases..."
                : samples.length === 0
                  ? "Connect backend to load sample cases"
                  : "Select a fictional 30-document case..."}
            </option>
            {samples.map((sample) => (
              <option key={sample.payload.case_id} value={sample.payload.case_id}>
                {sample.payload.case_id} — {sample.title}
              </option>
            ))}
          </select>
          {selectedSample && (
            <span
              className={`inline-flex shrink-0 items-center justify-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${decisionTagClass(
                selectedSample.expected_decision
              )}`}
            >
              Expected: {selectedSample.expected_decision}
            </span>
          )}
        </div>
      </div>

      {uploadNotice && (
        <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
          {uploadNotice}
        </div>
      )}
      {uploadError && (
        <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {uploadError}
        </div>
      )}

      {/* Case ID & Question */}
      <div className="space-y-4">
        <div>
          <label
            htmlFor="case-id-input"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Case ID
          </label>
          <input
            id="case-id-input"
            type="text"
            value={caseId}
            onChange={(e) => setCaseId(e.target.value)}
            placeholder="e.g., CASE-ELIGIBLE-01"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm font-mono text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <div>
          <label
            htmlFor="question-input"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600"
          >
            Placement Eligibility Question
          </label>
          <textarea
            id="question-input"
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., Is Priya Sharma eligible for the Acme Corp placement drive?"
            className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        {/* JSON Documents Editor */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="documents-json-input"
              className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600"
            >
              <FileJson className="h-3.5 w-3.5 text-indigo-600" />
              Documents JSON Array
            </label>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                !jsonValid
                  ? "bg-rose-100 text-rose-700"
                  : parsedCount > 0
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-500"
              }`}
            >
              {!jsonValid ? "Invalid JSON" : `${parsedCount} doc${parsedCount === 1 ? "" : "s"}`}
            </span>
          </div>
          <textarea
            id="documents-json-input"
            rows={12}
            value={documentsText}
            onChange={(e) => setDocumentsText(e.target.value)}
            spellCheck={false}
            placeholder={`[\n  {\n    "id": "DOC-01",\n    "text": "Training & Placement Office — FINAL Placement Policy..."\n  }\n]`}
            className="nice-scroll w-full resize-y rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-xs leading-relaxed text-slate-100 outline-none transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-200"
          />
          <p className="mt-1.5 text-[11px] text-slate-500">
            Accepts any non-empty array of <code className="font-mono text-slate-700">{`{"id", "text"}`}</code> objects with unique IDs.
          </p>
        </div>
      </div>

      {inputError && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
          {inputError}
        </div>
      )}

      {/* Verify Button */}
      <button
        type="button"
        onClick={onVerify}
        disabled={isSubmitting || !jsonValid}
        className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-300"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Verifying Eligibility...
          </>
        ) : (
          <>
            <Play className="h-4 w-4 fill-current" />
            Verify Eligibility
          </>
        )}
      </button>
    </section>
  );
}
