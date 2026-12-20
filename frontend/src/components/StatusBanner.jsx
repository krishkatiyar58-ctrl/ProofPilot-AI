import { Loader2, CheckCircle2, XCircle, X } from "lucide-react";

const PIPELINE_STEPS = ["Read", "Verify", "Prove"];

export default function StatusBanner({ status, message, extractionMode, onDismiss }) {
  if (status === "idle") return null;

  if (status === "loading") {
    return (
      <div className="animate-fade-up rounded-2xl border border-cobalt-200 bg-white p-5 shadow-soft">
        <div className="flex items-center gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cobalt-200 bg-cobalt-50 text-cobalt-700">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div>
            <p className="font-display text-base font-bold text-navy-900">
              Analyzing case evidence...
            </p>
            <p className="text-sm text-ink-secondary">
              Running backend pipeline via{" "}
              <strong className="font-semibold uppercase text-navy-900">
                {extractionMode || "API"}
              </strong>{" "}
              mode.
            </p>
          </div>
        </div>
        <div className="mt-4 grid gap-2.5 sm:grid-cols-3">
          {PIPELINE_STEPS.map((step, idx) => (
            <div
              key={step}
              className="flex items-center gap-2 rounded-lg border border-ivory-300 bg-ivory-100 px-3.5 py-2.5 text-sm font-semibold text-navy-900"
            >
              <span className="h-2 w-2 rounded-full bg-cobalt-700" />
              <span className="font-mono text-xs font-semibold text-ink-muted">
                0{idx + 1}
              </span>
              {step}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="animate-fade-up flex items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-950">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
          <span className="font-semibold">{message}</span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss status message"
            className="rounded-md border border-emerald-300 bg-white p-1 text-emerald-900 transition hover:bg-emerald-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="animate-fade-up flex items-start justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3.5 text-sm text-rose-950">
        <div className="flex items-start gap-2.5">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" />
          <div>
            <p className="text-sm font-bold text-rose-950">Verification Error</p>
            <p className="mt-0.5 text-sm leading-relaxed text-rose-900">{message}</p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss error"
            className="rounded-md border border-rose-300 bg-white p-1 text-rose-900 transition hover:bg-rose-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    );
  }

  return null;
}
