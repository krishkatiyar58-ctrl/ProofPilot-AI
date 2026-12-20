import { ShieldCheck, Sparkles, Database, WifiOff, ArrowDown } from "lucide-react";

export default function Header({ health, healthError, apiBaseUrl, onStartVerification }) {
  const isOnline = Boolean(health && health.status === "ok");
  const isGemini = isOnline && health.extraction_mode === "gemini";

  return (
    <header className="sticky top-0 z-30 border-b border-ivory-300 bg-[#FAF8F5]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-6 lg:px-8">
        {/* Brand */}
        <a href="#top" className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-900 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <span className="font-display text-[17px] font-bold tracking-tight text-navy-900">
              ProofPilot AI
            </span>
            <p className="text-xs font-medium text-ink-secondary">
              Evidence Intelligence
            </p>
          </div>
        </a>

        {/* Editorial Navigation */}
        <nav className="hidden items-center gap-7 text-sm font-medium text-ink-secondary md:flex">
          <a href="#process" className="transition hover:text-navy-900">
            Process
          </a>
          <a href="#workspace" className="transition hover:text-navy-900">
            Workspace
          </a>
          <a href="#api" className="transition hover:text-navy-900">
            API Spec
          </a>
        </nav>

        {/* Runtime Status & Primary CTA */}
        <div className="flex flex-wrap items-center gap-2.5">
          {isOnline ? (
            isGemini ? (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-cobalt-200 bg-cobalt-50 px-3 py-1 text-xs font-semibold text-cobalt-800"
                title={`Connected to ${apiBaseUrl} (live Gemini extraction)`}
              >
                <Sparkles className="h-3.5 w-3.5 text-cobalt-700" />
                GEMINI Live
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 rounded-full border border-ivory-400 bg-ivory-200 px-3 py-1 text-xs font-semibold text-navy-900"
                title={`Connected to ${apiBaseUrl} (deterministic offline mock mode)`}
              >
                <Database className="h-3.5 w-3.5 text-ink-secondary" />
                MOCK Mode
              </span>
            )
          ) : (
            <span
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-300 bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-900"
              title={healthError || `Cannot reach ${apiBaseUrl}`}
            >
              <WifiOff className="h-3.5 w-3.5" />
              API Offline
            </span>
          )}

          <button
            type="button"
            onClick={onStartVerification}
            className="inline-flex items-center gap-1.5 rounded-xl bg-cobalt-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cobalt-800 focus:outline-none focus:ring-2 focus:ring-cobalt-600 focus:ring-offset-2 focus:ring-offset-[#FAF8F5]"
          >
            Start Verification
            <ArrowDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}
