import {
  ArrowRight,
  CheckCircle2,
  FileText,
  GitBranch,
  Code2,
} from "lucide-react";

export default function HeroSection({ onStartVerification }) {
  return (
    <section
      id="top"
      className="border-b border-ivory-300 bg-[#FAF8F5] py-14 sm:py-20 lg:py-24"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12 lg:gap-14">
          {/* Editorial Copy */}
          <div className="animate-fade-up lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-cobalt-200 bg-cobalt-50 px-3.5 py-1 text-xs font-semibold tracking-wide text-cobalt-800">
              Klymb Context War · Placement Verification
            </p>

            <h1 className="mt-6 font-display text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-navy-900 sm:text-5xl lg:text-[56px]">
              Every Decision.{" "}
              <span className="text-cobalt-700">Backed by Evidence.</span>
            </h1>

            <p className="mt-6 max-w-xl text-lg font-normal leading-relaxed text-ink-secondary">
              ProofPilot AI verifies student placement eligibility across conflicting policies, official corrections, and noisy documents—delivering a deterministic verdict paired with the smallest set of valid proof IDs.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onStartVerification}
                className="inline-flex items-center gap-2 rounded-xl bg-cobalt-700 px-6 py-3.5 text-[15px] font-semibold text-white shadow-soft transition hover:bg-cobalt-800 focus:outline-none focus:ring-2 focus:ring-cobalt-600 focus:ring-offset-2 focus:ring-offset-[#FAF8F5]"
              >
                Start Verification
                <ArrowRight className="h-4 w-4" />
              </button>

              <a
                href="#api"
                className="inline-flex items-center gap-2 rounded-xl border border-ivory-400 bg-white px-5 py-3.5 text-[15px] font-semibold text-navy-900 transition hover:border-navy-900 hover:bg-ivory-200"
              >
                <Code2 className="h-4 w-4 text-cobalt-700" />
                View API Contract
              </a>
            </div>

            <dl className="mt-10 grid max-w-lg grid-cols-3 gap-6 border-t border-ivory-300 pt-6">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Decisions
                </dt>
                <dd className="mt-1 font-display text-lg font-bold text-navy-900">
                  3 States
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Evidence Limit
                </dt>
                <dd className="mt-1 font-display text-lg font-bold text-navy-900">
                  1–5 IDs
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Engine
                </dt>
                <dd className="mt-1 font-display text-lg font-bold text-navy-900">
                  Deterministic
                </dd>
              </div>
            </dl>
          </div>

          {/* Illustrative Product Preview Card (explicitly labeled) */}
          <div className="animate-fade-up lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-ivory-300 bg-white shadow-elevated">
              {/* Preview Top Bar */}
              <div className="flex items-center justify-between gap-2 border-b border-ivory-300 bg-ivory-200 px-5 py-3">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-ivory-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-ivory-400" />
                  <span className="h-2.5 w-2.5 rounded-full bg-ivory-400" />
                  <span className="ml-2 font-mono text-xs font-semibold text-ink-secondary">
                    CASE-ELIGIBLE-01
                  </span>
                </div>
                <span className="rounded-full border border-ivory-400 bg-white px-2.5 py-0.5 text-xs font-semibold text-ink-secondary">
                  Sample Preview
                </span>
              </div>

              {/* Preview Body */}
              <div className="space-y-5 p-6">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-700 text-white">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                        Verified Verdict
                      </p>
                      <p className="font-display text-lg font-bold text-navy-900">
                        Eligible
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-emerald-900">
                    3 / 5 evidence IDs
                  </span>
                </div>

                {/* Cited Evidence Preview */}
                <div>
                  <p className="mb-2.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
                    Minimum Sufficient Evidence
                  </p>
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <div className="rounded-xl border border-l-4 border-ivory-300 border-l-cobalt-700 bg-white p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-navy-900">
                          DOC-07
                        </span>
                        <FileText className="h-3.5 w-3.5 text-cobalt-700" />
                      </div>
                      <p className="mt-1 text-xs font-semibold text-cobalt-800">
                        Final Policy
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">
                        CGPA ≥ 7.0, 0 backlogs, unplaced.
                      </p>
                    </div>
                    <div className="rounded-xl border border-l-4 border-ivory-300 border-l-sky-600 bg-white p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-navy-900">
                          DOC-18
                        </span>
                        <FileText className="h-3.5 w-3.5 text-sky-700" />
                      </div>
                      <p className="mt-1 text-xs font-semibold text-sky-900">
                        Official Record
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">
                        CGPA 7.8, CSE, 2026, 0 backlogs.
                      </p>
                    </div>
                    <div className="rounded-xl border border-l-4 border-ivory-300 border-l-teal-600 bg-white p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-navy-900">
                          DOC-24
                        </span>
                        <FileText className="h-3.5 w-3.5 text-teal-700" />
                      </div>
                      <p className="mt-1 text-xs font-semibold text-teal-900">
                        Placement Status
                      </p>
                      <p className="mt-1 text-xs text-ink-secondary">
                        Unplaced verified by TPO.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Excluded Lineage Note */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ivory-300 bg-ivory-100 px-3.5 py-2.5 text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <GitBranch className="h-3.5 w-3.5 text-cobalt-700" />
                    Draft <code className="font-mono font-semibold text-navy-900">DOC-03</code> replaced by{" "}
                    <code className="font-mono font-semibold text-navy-900">DOC-07</code>
                  </span>
                  <span className="font-semibold text-rose-800">
                    Rumor DOC-12 excluded
                  </span>
                </div>

                {/* Strict JSON Preview */}
                <pre className="overflow-x-auto rounded-xl border border-ivory-300 bg-ivory-50 p-3.5 font-mono text-xs font-medium leading-relaxed text-navy-900">
{`{
  "case_id": "CASE-ELIGIBLE-01",
  "decision": "eligible",
  "evidence": ["DOC-07", "DOC-18", "DOC-24"]
}`}
                </pre>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
