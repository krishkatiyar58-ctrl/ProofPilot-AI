import { useRef, useState } from "react";
import {
  Play,
  Upload,
  FileJson,
  Loader2,
  RotateCcw,
  FolderOpen,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";

function expectedChipClass(expected) {
  if (expected === "eligible") {
    return "border-emerald-300 bg-emerald-100 text-emerald-900";
  }
  if (expected === "ineligible") {
    return "border-rose-300 bg-rose-100 text-rose-900";
  }
  return "border-amber-300 bg-amber-100 text-amber-950";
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
  const [isDragging, setIsDragging] = useState(false);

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

  const processJsonFile = (file) => {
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
            `Loaded "${parsed.case_id || file.name}" (${parsed.documents.length} docs).`
          );
        } else {
          setUploadError(
            "JSON must be a case object { case_id, question, documents } or a documents array."
          );
        }
      } catch {
        setUploadError(`Could not parse JSON in ${file.name}.`);
      }
    };
    reader.readAsText(file);
  };

  const handleFileUpload = (event) => {
    const file = event.target.files?.[0];
    processJsonFile(file);
    event.target.value = "";
  };

  const handleDrop = (event) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) processJsonFile(file);
  };

  const handleSampleChange = (value) => {
    setUploadNotice("");
    setUploadError("");
    onSelectSample(value);
  };

  const handleClear = () => {
    setUploadNotice("");
    setUploadError("");
    onReset();
  };

  const selectedSample = samples.find(
    (s) => s.payload.case_id === selectedSampleId
  );

  return (
    <section className="overflow-hidden rounded-2xl border border-ivory-300 bg-white shadow-soft">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 border-b border-ivory-300 bg-ivory-200 px-5 py-4">
        <div>
          <h2 className="font-display text-base font-bold text-navy-900">
            Case Input
          </h2>
          <p className="text-xs font-medium text-ink-secondary">
            Load a sample case or upload your JSON
          </p>
        </div>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1.5 rounded-lg border border-ivory-400 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:bg-ivory-100"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Clear
        </button>
      </div>

      <div className="space-y-4 p-5">
        {/* Sample Cases */}
        <div>
          <label
            htmlFor="sample-select"
            className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-navy-900"
          >
            <span className="inline-flex items-center gap-1.5">
              <FolderOpen className="h-4 w-4 text-cobalt-700" />
              Fictional Sample Case
            </span>
            {selectedSample && (
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${expectedChipClass(
                  selectedSample.expected_decision
                )}`}
              >
                Target: {selectedSample.expected_decision}
              </span>
            )}
          </label>
          <select
            id="sample-select"
            value={selectedSampleId}
            onChange={(e) => handleSampleChange(e.target.value)}
            disabled={samplesLoading || samples.length === 0}
            className="w-full rounded-xl border border-ivory-400 bg-white px-3.5 py-2.5 text-sm font-medium text-navy-900 outline-none transition focus:border-cobalt-600 focus:ring-2 focus:ring-cobalt-100 disabled:cursor-not-allowed disabled:bg-ivory-200 disabled:text-ink-muted"
          >
            <option value="">
              {samplesLoading
                ? "Loading benchmark cases..."
                : samples.length === 0
                  ? "Connect backend API to load samples"
                  : "Select a fictional 30-document case..."}
            </option>
            {samples.map((sample) => (
              <option key={sample.payload.case_id} value={sample.payload.case_id}>
                {sample.payload.case_id} — {sample.title}
              </option>
            ))}
          </select>
        </div>

        {/* Drag-and-Drop JSON Upload */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border-2 border-dashed px-4 py-3 transition ${
            isDragging
              ? "border-cobalt-600 bg-cobalt-50"
              : "border-ivory-400 bg-ivory-50 hover:border-cobalt-600 hover:bg-cobalt-50"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileUpload}
            className="hidden"
          />
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-ivory-300 bg-white text-cobalt-700">
              <Upload className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold text-navy-900">
                Upload or drop JSON case
              </p>
              <p className="text-xs text-ink-secondary">
                Case object or documents array
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-md border border-ivory-400 bg-white px-2 py-1 text-xs font-semibold text-navy-900">
            .JSON
          </span>
        </div>

        {uploadNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm font-medium text-emerald-950">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
            <span>{uploadNotice}</span>
          </div>
        )}
        {uploadError && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-950">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-700" />
            <span>{uploadError}</span>
          </div>
        )}

        <div className="h-px bg-ivory-300" />

        {/* Case ID */}
        <div>
          <label
            htmlFor="case-id-input"
            className="mb-1.5 block text-xs font-semibold text-navy-900"
          >
            Case ID
          </label>
          <input
            id="case-id-input"
            type="text"
            value={caseId}
            onChange={(e) => setCaseId(e.target.value)}
            placeholder="CASE-ELIGIBLE-01"
            className="w-full rounded-xl border border-ivory-400 bg-white px-3.5 py-2.5 font-mono text-sm font-medium text-navy-900 placeholder-ink-muted outline-none transition focus:border-cobalt-600 focus:ring-2 focus:ring-cobalt-100"
          />
        </div>

        {/* Question */}
        <div>
          <label
            htmlFor="question-input"
            className="mb-1.5 block text-xs font-semibold text-navy-900"
          >
            Eligibility Question
          </label>
          <textarea
            id="question-input"
            rows={2}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Is Priya Sharma eligible for the Acme Corp placement drive?"
            className="w-full resize-y rounded-xl border border-ivory-400 bg-white px-3.5 py-2.5 text-[15px] leading-snug text-navy-900 placeholder-ink-muted outline-none transition focus:border-cobalt-600 focus:ring-2 focus:ring-cobalt-100"
          />
        </div>

        {/* Documents JSON Editor */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="documents-json-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-navy-900"
            >
              <FileJson className="h-4 w-4 text-cobalt-700" />
              Documents JSON Payload
            </label>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                !jsonValid
                  ? "border-rose-300 bg-rose-100 text-rose-900"
                  : parsedCount > 0
                    ? "border-cobalt-200 bg-cobalt-50 text-cobalt-800"
                    : "border-ivory-300 bg-ivory-200 text-ink-secondary"
              }`}
            >
              {!jsonValid ? "Invalid JSON" : `${parsedCount} doc${parsedCount === 1 ? "" : "s"}`}
            </span>
          </div>
          <textarea
            id="documents-json-input"
            rows={11}
            value={documentsText}
            onChange={(e) => setDocumentsText(e.target.value)}
            spellCheck={false}
            placeholder={`[\n  {\n    "id": "DOC-01",\n    "text": "Training & Placement Office — FINAL Policy..."\n  }\n]`}
            className="nice-scroll-light w-full resize-y rounded-xl border border-ivory-400 bg-ivory-50 p-3.5 font-mono text-[13.5px] leading-relaxed text-navy-900 placeholder-ink-muted outline-none transition focus:border-cobalt-600 focus:bg-white focus:ring-2 focus:ring-cobalt-100"
          />
          <p className="mt-1.5 text-xs text-ink-secondary">
            Non-empty JSON array of{" "}
            <code className="rounded border border-ivory-300 bg-ivory-200 px-1.5 py-0.5 font-mono text-xs font-medium text-navy-900">
              {`{ id, text }`}
            </code>{" "}
            with unique IDs.
          </p>
        </div>

        {inputError && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-950">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
            <span>{inputError}</span>
          </div>
        )}

        {/* Primary Verify CTA */}
        <button
          type="button"
          onClick={onVerify}
          disabled={isSubmitting || !jsonValid}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-cobalt-700 px-5 py-3.5 text-[15px] font-semibold text-white shadow-soft transition hover:bg-cobalt-800 focus:outline-none focus:ring-2 focus:ring-cobalt-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:border disabled:border-ivory-400 disabled:bg-ivory-200 disabled:text-ink-secondary"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Running Verification...
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" />
              Verify Eligibility
            </>
          )}
        </button>
      </div>
    </section>
  );
}
