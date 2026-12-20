import { Lock, Server, FileCode2, ShieldCheck } from "lucide-react";

const GUARANTEES = [
  {
    Icon: FileCode2,
    title: "Strict 3-field contract",
    body: "POST /api/context-war returns strictly case_id, decision, and evidence—no extra fields, no invented IDs, and 1–5 distinct valid references.",
  },
  {
    Icon: Server,
    title: "Shared deterministic pipeline",
    body: "The dashboard calls POST /api/context-war/analyze, which executes the exact same Python pipeline as the judge endpoint so results never diverge.",
  },
  {
    Icon: ShieldCheck,
    title: "Grounding & injection defense",
    body: "Extracted values are checked against source text, unknown references are dropped, and adversarial prompt-injection messages are neutralized.",
  },
  {
    Icon: Lock,
    title: "Backend-only credentials",
    body: "Gemini API keys live exclusively in backend environment variables and are never exposed in frontend bundles or repository files.",
  },
];

export default function ApiDetailsSection({ apiBaseUrl }) {
  return (
    <section
      id="api"
      className="border-t border-ivory-300 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-start">
          {/* Technical Details */}
          <div className="lg:col-span-6">
            <p className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
              Technical Architecture
            </p>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-navy-900">
              Built for strict judge API evaluation.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-ink-secondary">
              Powered by Python, FastAPI, Pydantic v2, React, Vite, and Tailwind CSS. Supports Gemini API structured extraction and deterministic offline MOCK mode.
            </p>

            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {GUARANTEES.map(({ Icon, title, body }) => (
                <div
                  key={title}
                  className="rounded-xl border border-ivory-300 bg-[#FAF8F5] p-4"
                >
                  <Icon className="h-5 w-5 text-cobalt-700" />
                  <h3 className="mt-3 text-sm font-bold text-navy-900">
                    {title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                    {body}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* API Spec Card */}
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-ivory-300 bg-[#FAF8F5] shadow-soft">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-300 bg-ivory-200 px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-md bg-cobalt-700 px-2 py-0.5 font-mono text-xs font-bold text-white">
                    POST
                  </span>
                  <span className="font-mono text-sm font-bold text-navy-900">
                    /api/context-war
                  </span>
                </div>
                <span className="font-mono text-xs font-medium text-ink-secondary">
                  Strict JSON
                </span>
              </div>

              <div className="space-y-4 p-5">
                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
                    Request Payload
                  </p>
                  <pre className="nice-scroll-light overflow-x-auto rounded-xl border border-ivory-300 bg-white p-4 font-mono text-[13px] font-medium leading-relaxed text-navy-900">
{`{
  "case_id": "CASE-001",
  "question": "Is the student eligible for Acme Corp?",
  "documents": [
    { "id": "DOC-1", "text": "..." },
    { "id": "DOC-2", "text": "..." }
  ]
}`}
                  </pre>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-muted">
                    Response Payload
                  </p>
                  <pre className="nice-scroll-light overflow-x-auto rounded-xl border border-ivory-300 bg-white p-4 font-mono text-[13px] font-medium leading-relaxed text-navy-900">
{`{
  "case_id": "CASE-001",
  "decision": "eligible | ineligible | insufficient_info",
  "evidence": ["DOC-2", "DOC-3"]
}`}
                  </pre>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ivory-300 pt-3 text-xs text-ink-secondary">
                  <span>
                    Additional endpoints:{" "}
                    <code className="font-mono font-semibold text-navy-900">
                      /api/health
                    </code>
                    ,{" "}
                    <code className="font-mono font-semibold text-navy-900">
                      /api/samples
                    </code>
                    ,{" "}
                    <code className="font-mono font-semibold text-navy-900">
                      /api/context-war/analyze
                    </code>
                  </span>
                </div>
                <p className="font-mono text-xs text-ink-muted">
                  Active API base URL: {apiBaseUrl}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
