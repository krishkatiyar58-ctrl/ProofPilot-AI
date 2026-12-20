import { Loader2, CheckCircle2, AlertTriangle, XCircle } from "lucide-react";

export default function StatusBanner({ status, message, onDismiss }) {
  if (status === "idle") return null;

  if (status === "loading") {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-indigo-600" />
        <div>
          <p className="font-semibold">Analyzing case documents...</p>
          <p className="text-xs text-indigo-700/80">
            Extracting structured facts, resolving corrections/conflicts, and selecting minimum sufficient evidence via FastAPI.
          </p>
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        <div className="flex items-center gap-2.5">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          <span className="font-medium">{message}</span>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="text-xs font-semibold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        )}
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
        <div className="flex items-start gap-2.5">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold">Verification failed</p>
            <p className="mt-0.5 text-xs text-rose-700">{message}</p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 text-xs font-semibold text-rose-700 hover:underline"
          >
            Dismiss
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
      <span>{message}</span>
    </div>
  );
}
