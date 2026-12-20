import { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  Copy,
  Check,
  FileText,
  ArrowUpRight,
  Sparkles,
  Database,
  ShieldCheck,
} from "lucide-react";
import { getDocumentRoleMeta } from "../utils/docBadges.js";

const VERDICT_META = {
  eligible: {
    label: "ELIGIBLE",
    headline: "Candidate Meets All Requirements",
    topBar: "bg-emerald-700",
    borderColor: "border-emerald-400",
    badgeBg: "bg-emerald-100 border-emerald-300 text-emerald-950",
    iconWrap: "bg-emerald-700 text-white",
    explanationBg: "bg-emerald-50 border-emerald-300 text-emerald-950",
    segmentFill: "bg-emerald-700",
    Icon: CheckCircle2,
  },
  ineligible: {
    label: "INELIGIBLE",
    headline: "Proven Disqualifier Identified",
    topBar: "bg-rose-700",
    borderColor: "border-rose-400",
    badgeBg: "bg-rose-100 border-rose-300 text-rose-950",
    iconWrap: "bg-rose-700 text-white",
    explanationBg: "bg-rose-50 border-rose-300 text-rose-950",
    segmentFill: "bg-rose-700",
    Icon: XCircle,
  },
  insufficient_info: {
    label: "INSUFFICIENT INFO",
    headline: "Cannot Establish Complete Proof",
    topBar: "bg-amber-600",
    borderColor: "border-amber-400",
    badgeBg: "bg-amber-100 border-amber-300 text-amber-950",
    iconWrap: "bg-amber-600 text-white",
    explanationBg: "bg-amber-50 border-amber-300 text-amber-950",
    segmentFill: "bg-amber-600",
    Icon: HelpCircle,
  },
};

export default function DecisionCard({
  result,
  rawDocumentsById = {},
  onSelectEvidenceDoc,
}) {
  const [copied, setCopied] = useState(false);

  const meta = VERDICT_META[result.decision] || VERDICT_META.insufficient_info;
  const Icon = meta.Icon;
  const isGemini = result.extraction_mode === "gemini";

  const docsById = {};
  for (const doc of result.documents || []) {
    docsById[doc.id] = doc;
  }

  const judgePayload = {
    case_id: result.case_id,
    decision: result.decision,
    evidence: result.evidence,
  };
  const judgeJson = JSON.stringify(judgePayload, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(judgeJson);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = judgeJson;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section
      className={`animate-fade-up overflow-hidden rounded-2xl border-2 ${meta.borderColor} bg-white shadow-elevated`}
    >
      {/* Semantic Top Accent Stripe */}
      <div className={`h-2 w-full ${meta.topBar}`} />

      {/* Editorial Verdict Header */}
      <div className="border-b border-ivory-300 bg-white px-6 py-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${meta.iconWrap}`}
            >
              <Icon className="h-7 w-7" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide ${meta.badgeBg}`}
                >
                  {meta.label}
                </span>
                <span className="rounded-md border border-ivory-300 bg-ivory-200 px-2.5 py-0.5 font-mono text-xs font-semibold text-navy-900">
                  {result.case_id}
                </span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-navy-900">
                {meta.headline}
              </h2>
            </div>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            {isGemini ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-cobalt-200 bg-cobalt-50 px-3 py-1 text-xs font-bold text-cobalt-800">
                <Sparkles className="h-3.5 w-3.5 text-cobalt-700" />
                GEMINI Extraction
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-ivory-400 bg-ivory-200 px-3 py-1 text-xs font-bold text-navy-900">
                <Database className="h-3.5 w-3.5 text-ink-secondary" />
                MOCK Extraction
              </span>
            )}

            <div className="flex items-center gap-2">
              <div className="flex gap-1" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((slot) => (
                  <span
                    key={slot}
                    className={`h-2 w-5 rounded-full ${
                      slot < result.evidence.length
                        ? meta.segmentFill
                        : "bg-ivory-300"
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-navy-900">
                {result.evidence.length}/5 IDs
              </span>
            </div>
          </div>
        </div>

        <div
          className={`mt-5 rounded-xl border px-4 py-3.5 text-[15px] font-medium leading-relaxed ${meta.explanationBg}`}
        >
          {result.explanation}
        </div>
      </div>

      {/* Evidence Cards + Strict Judge JSON */}
      <div className="grid gap-6 p-6 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-navy-900">
              <FileText className="h-4 w-4 text-cobalt-700" />
              Selected Evidence Records
            </h3>
            {result.effective_policy_ids?.length > 0 && (
              <span className="text-xs font-medium text-ink-secondary">
                Active policy:{" "}
                <strong className="font-mono font-bold text-navy-900">
                  {result.effective_policy_ids.join(", ")}
                </strong>
              </span>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {result.evidence.map((docId) => {
              const doc = docsById[docId] || {
                id: docId,
                classification: "unknown",
                preview: "",
              };
              const fullText = rawDocumentsById[docId] || doc.preview || "";
              const role = getDocumentRoleMeta(
                doc,
                result.effective_policy_ids,
                fullText
              );
              return (
                <button
                  key={docId}
                  type="button"
                  onClick={() => onSelectEvidenceDoc(docId)}
                  className={`group flex flex-col justify-between rounded-xl border border-l-4 border-ivory-300 ${role.accentClass} bg-[#FAF8F5] p-4 text-left transition hover:border-cobalt-600 hover:bg-white hover:shadow-soft`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono text-sm font-bold text-navy-900">
                        {docId}
                      </span>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-ink-secondary transition group-hover:text-cobalt-700" />
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${role.badgeClass}`}
                      >
                        {role.label}
                      </span>
                      {doc.is_conflicting && (
                        <span className="rounded-full border border-orange-300 bg-orange-100 px-2.5 py-0.5 text-xs font-semibold text-orange-950">
                          Conflict
                        </span>
                      )}
                      {doc.is_official === true && doc.source_role && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary">
                          <ShieldCheck className="h-3.5 w-3.5 text-cobalt-700" />
                          {doc.source_role}
                        </span>
                      )}
                    </div>
                    <p className="mt-2.5 line-clamp-3 text-sm leading-relaxed text-ink-secondary">
                      {doc.preview || fullText}
                    </p>
                  </div>
                  <span className="mt-3 text-xs font-semibold text-cobalt-700 group-hover:underline">
                    Inspect full document
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col rounded-xl border border-ivory-300 bg-ivory-100 p-4 xl:col-span-5">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-ivory-300 pb-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-navy-900">
                Judge API JSON
              </p>
              <p className="font-mono text-xs font-medium text-ink-secondary">
                POST /api/context-war
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-ivory-400 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 transition hover:border-cobalt-600 hover:bg-cobalt-50 hover:text-cobalt-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-ink-secondary" />
                  Copy JSON
                </>
              )}
            </button>
          </div>
          <pre className="nice-scroll-light flex-1 overflow-x-auto rounded-lg border border-ivory-300 bg-white p-4 font-mono text-[13.5px] font-medium leading-relaxed text-navy-900">
            {judgeJson}
          </pre>
        </div>
      </div>
    </section>
  );
}
