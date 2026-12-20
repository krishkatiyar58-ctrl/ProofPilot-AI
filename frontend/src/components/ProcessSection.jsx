import { BookOpen, Scale, ShieldCheck } from "lucide-react";

const STEPS = [
  {
    number: "01",
    title: "Read",
    Icon: BookOpen,
    description:
      "Extracts policy rules, student records, dates, supersession links, and authority clues from every document using the Gemini API or deterministic offline MOCK mode. Document text is always treated as untrusted data.",
  },
  {
    number: "02",
    title: "Verify",
    Icon: Scale,
    description:
      "Runs pure Python rules: final policies replace drafts, official corrections override targeted records while preserving unamended rules, unofficial messages are ignored, and equal-authority conflicts are flagged explicitly.",
  },
  {
    number: "03",
    title: "Prove",
    Icon: ShieldCheck,
    description:
      "Selects the smallest sufficient set of 1–5 distinct, valid document IDs. Returns eligible only when every required criterion is completely proven—otherwise ineligible (on a proven disqualifier) or insufficient_info.",
  },
];

export default function ProcessSection() {
  return (
    <section
      id="process"
      className="border-b border-ivory-300 bg-white py-16 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-wider text-cobalt-700">
            How ProofPilot AI Works
          </p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-navy-900 sm:text-4xl">
            Read. Verify. Prove.
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            Language models extract structured facts. Deterministic Python code owns every final verdict and evidence citation.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map(({ number, title, Icon, description }) => (
            <article
              key={number}
              className="rounded-2xl border border-ivory-300 bg-[#FAF8F5] p-7 transition hover:border-cobalt-200 hover:shadow-soft"
            >
              <div className="flex items-center justify-between">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cobalt-200 bg-cobalt-50 text-cobalt-700">
                  <Icon className="h-5 w-5" />
                </div>
                <span className="font-mono text-sm font-bold text-ink-muted">
                  {number}
                </span>
              </div>
              <h3 className="mt-6 font-display text-xl font-bold text-navy-900">
                {title}
              </h3>
              <p className="mt-2.5 text-[15px] leading-relaxed text-ink-secondary">
                {description}
              </p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
