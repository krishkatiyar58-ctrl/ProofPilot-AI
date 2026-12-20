import { ShieldCheck, Wifi, WifiOff, Cpu } from "lucide-react";

export default function Header({ health, healthError, apiBaseUrl }) {
  const isOnline = Boolean(health && health.status === "ok");

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                ProofPilot AI
              </h1>
              <span className="hidden rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-indigo-700 sm:inline-flex">
                Context War
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Evidence-backed placement eligibility verification
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          {isOnline ? (
            <>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 font-medium text-emerald-700"
                title={`Connected to ${apiBaseUrl}`}
              >
                <Wifi className="h-3.5 w-3.5" />
                Backend Connected
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 font-medium text-slate-700">
                <Cpu className="h-3.5 w-3.5 text-indigo-600" />
                Mode:{" "}
                <strong className="font-semibold uppercase text-slate-900">
                  {health.extraction_mode}
                </strong>
              </span>
            </>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 font-medium text-rose-700"
              title={healthError || `Cannot reach ${apiBaseUrl}`}
            >
              <WifiOff className="h-3.5 w-3.5" />
              Backend Offline
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
