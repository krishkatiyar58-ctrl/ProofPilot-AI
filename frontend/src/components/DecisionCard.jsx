import { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  HelpCircle,
  Copy,
  Check,
  FileText,
  Scale,
} from "lucide-react";

const DECISION_STYLES = {
  eligible: {
    label: "Eligible",
    cardBorder: "border-emerald-200",
    bannerBg: "bg-gradient-to-r from-emerald-600 to-teal-600",
    badgeBg: "bg-emerald-100 text-emerald-800 border-emerald-200",
    chipBg: "bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100",
    Icon: CheckCircle2,
  },
  ineligible: {
    label: "Ineligible",
    cardBorder: "border-rose-200",
    bannerBg: "bg-gradient-to-r from-rose-600 to-red-600",
    badgeBg: "bg-rose-100 text-rose-800 border-rose-200",
    chipBg: "bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100",
    Icon: XCircle,
  },
  insufficient_info: {
    label: "Insufficient Info",
    cardBorder: "border-amber-200",
    bannerBg: "bg-gradient-to-r from-amber-500 to-orange-500",
    badgeBg: "bg-amber-100 text-amber-900 border-amber-200",
    chipBg: "bg-amber-50 text-amber-900 border-amber-200 hover:bg-amber-100",
    Icon: HelpCircle,
  },
};

export default function DecisionCard({ result, onSelectEvidenceDoc }) {
  const [copied, setCopied] = useState(false);

  const style = DECISION_STYLES[result.decision] || DECISION_STYLES.insufficient_info;
  const Icon = style.Icon;

  // Strict Judge API payload: EXACTLY { case_id, decision, evidence }
  const judgePayload = {
    case_id: result.case_id,
    decision: result.decision,
    evidence: result.evidence,
  };
  const judgeJson = JSON.stringify(judgePayload, null, 2);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(judgeJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = judgeJson;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <section
      className={`overflow-hidden rounded-2xl border ${style.cardBorder} bg-white shadow-soft`}
    >
      {/* Prominent Decision Banner */}
      <div className={`${style.bannerBg} px-5 py-5 text-white sm:px-6`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-sm">
              <Icon className="h-7 w-7 text-white" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-widest text-white/85">
                Final Eligibility Decision
              </p>
              <h2 className="text-2xl font-bold tracking-tight">{style.label}</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur-sm font-mono">
              {result.case_id}
            </span>
            <span className="rounded-full bg-white/20 px-3 py-1 backdrop-blur-sm">
              Evidence: {result.evidence.length} / 5
            </span>
          </div>
        </div>
      </div>

      {/* Explanation + Evidence Chips + Copyable Judge JSON */}
      <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-3">
          <div>
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Scale className="h-3.5 w-3.5 text-indigo-600" />
              Plain-English Explanation
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
              {result.explanation}
            </p>
          </div>

          <div>
            <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <FileText className="h-3.5 w-3.5 text-indigo-600" />
              Minimum Sufficient Evidence IDs
            </h3>
            <div className="flex flex-wrap gap-2">
              {result.evidence.map((docId) => (
                <button
                  key={docId}
                  type="button"
                  onClick={() => onSelectEvidenceDoc(docId)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold transition ${style.chipBg}`}
                  title={`Inspect ${docId} in Document Explorer`}
                >
                  <FileText className="h-3.5 w-3.5" />
                  {docId}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Click any evidence ID to jump to and expand its full text below.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span>
              Extraction mode:{" "}
              <strong className="font-semibold uppercase text-slate-700">
                {result.extraction_mode}
              </strong>
            </span>
            {result.effective_policy_ids?.length > 0 && (
              <span>
                Effective policy:{" "}
                <strong className="font-mono font-semibold text-slate-700">
                  {result.effective_policy_ids.join(", ")}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Strict Judge API JSON Output */}
        <div className="flex flex-col rounded-xl border border-slate-200 bg-slate-950 p-4 text-slate-100 lg:col-span-2">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-300">
                Exact Judge API JSON
              </p>
              <p className="font-mono text-[10px] text-slate-400">
                POST /api/context-war
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy JSON
                </>
              )}
            </button>
          </div>
          <pre className="nice-scroll overflow-x-auto font-mono text-xs leading-relaxed text-emerald-300">
            {judgeJson}
          </pre>
        </div>
      </div>
    </section>
  );
}
