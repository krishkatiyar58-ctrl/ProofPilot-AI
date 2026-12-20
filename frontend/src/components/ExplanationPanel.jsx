import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  HelpCircle,
  ArrowRight,
  GitBranch,
  Info,
  ClipboardCheck,
} from "lucide-react";

const STATUS_BADGE = {
  pass: {
    label: "Pass",
    classes: "border-emerald-300 bg-emerald-100 text-emerald-950",
    Icon: CheckCircle2,
  },
  fail: {
    label: "Fail",
    classes: "border-rose-300 bg-rose-100 text-rose-950",
    Icon: XCircle,
  },
  conflict: {
    label: "Conflict",
    classes: "border-orange-300 bg-orange-100 text-orange-950",
    Icon: AlertTriangle,
  },
  missing: {
    label: "Missing",
    classes: "border-amber-300 bg-amber-100 text-amber-950",
    Icon: HelpCircle,
  },
};

export default function ExplanationPanel({ result, onSelectDoc }) {
  const {
    criteria = [],
    conflicts = [],
    missing_requirements: missing = [],
    superseded_records: superseded = [],
    uncertainty_notes: uncertaintyNotes = [],
  } = result;

  const docsById = {};
  for (const doc of result.documents || []) {
    docsById[doc.id] = doc;
  }

  return (
    <div className="space-y-5">
      {/* Criteria Breakdown Table */}
      <section className="overflow-hidden rounded-2xl border border-ivory-300 bg-white shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ivory-300 bg-ivory-200 px-5 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <ClipboardCheck className="h-5 w-5 text-cobalt-700" />
            <div>
              <h3 className="font-display text-base font-bold text-navy-900">
                Eligibility Criteria Breakdown
              </h3>
              <p className="text-xs font-medium text-ink-secondary">
                Dynamic rules extracted from the active policy and verified deterministically
              </p>
            </div>
          </div>
          <span className="rounded-full border border-ivory-400 bg-white px-3 py-1 font-mono text-xs font-bold tabular-nums text-navy-900">
            {criteria.length} rule{criteria.length === 1 ? "" : "s"}
          </span>
        </div>

        <div className="p-5 sm:px-6">
          {criteria.length === 0 ? (
            <div className="rounded-xl border border-dashed border-ivory-400 bg-ivory-50 px-4 py-6 text-center text-sm font-medium text-ink-secondary">
              No authoritative placement policy rules were found in the submitted documents.
            </div>
          ) : (
            <div className="nice-scroll-light overflow-x-auto">
              <table className="w-full min-w-[660px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-ivory-300 text-xs font-bold uppercase tracking-wide text-ink-secondary">
                    <th className="py-3 pr-4">Criterion</th>
                    <th className="py-3 pr-4">Policy Requirement</th>
                    <th className="py-3 pr-4">Resolved Fact</th>
                    <th className="py-3 pr-4">Status</th>
                    <th className="py-3">Source IDs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ivory-200">
                  {criteria.map((item) => {
                    const badge = STATUS_BADGE[item.status] || STATUS_BADGE.missing;
                    const StatusIcon = badge.Icon;
                    return (
                      <tr
                        key={item.criterion_key}
                        className="align-top transition hover:bg-ivory-50"
                      >
                        <td className="py-3.5 pr-4">
                          <p className="text-sm font-bold text-navy-900">
                            {item.label}
                          </p>
                          <p className="font-mono text-xs font-medium text-ink-muted">
                            {item.criterion_key}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 text-sm leading-relaxed text-navy-900">
                          {item.required_rule}
                        </td>
                        <td className="py-3.5 pr-4 text-sm">
                          <p className="font-semibold text-navy-900">
                            {item.resolved_value ?? (
                              <span className="font-medium italic text-ink-muted">
                                Missing record
                              </span>
                            )}
                          </p>
                          {item.notes && (
                            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                              {item.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${badge.classes}`}
                          >
                            <StatusIcon className="h-3.5 w-3.5" />
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3.5">
                          <div className="flex flex-wrap gap-1.5">
                            {item.evidence_ids.map((id) => (
                              <button
                                key={id}
                                type="button"
                                onClick={() => onSelectDoc(id)}
                                className="rounded-md border border-ivory-400 bg-white px-2.5 py-1 font-mono text-xs font-bold text-navy-900 transition hover:border-cobalt-600 hover:bg-cobalt-50 hover:text-cobalt-800"
                              >
                                {id}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      {/* Conflicts & Missing Information */}
      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-ivory-300 bg-white p-5 shadow-soft">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-navy-900">
              <AlertTriangle
                className={`h-4 w-4 ${
                  conflicts.length > 0 ? "text-orange-700" : "text-ink-muted"
                }`}
              />
              Equal-Authority Conflicts
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                conflicts.length > 0
                  ? "border-orange-300 bg-orange-100 text-orange-950"
                  : "border-ivory-300 bg-ivory-200 text-ink-secondary"
              }`}
            >
              {conflicts.length}
            </span>
          </div>

          {conflicts.length === 0 ? (
            <p className="text-sm text-ink-secondary">
              No unresolved equal-authority conflicts detected across active records.
            </p>
          ) : (
            <div className="space-y-3">
              {conflicts.map((conflict, idx) => (
                <div
                  key={`${conflict.field_key}-${idx}`}
                  className="rounded-xl border border-orange-300 bg-orange-50 p-3.5 text-sm"
                >
                  <p className="font-bold text-orange-950">
                    {conflict.scope === "policy" ? "Policy" : "Student Record"} ·{" "}
                    <code className="font-mono">{conflict.field_key}</code>
                  </p>
                  <p className="mt-1 leading-relaxed text-navy-900">
                    {conflict.description}
                  </p>
                  {conflict.uncertainty_note && (
                    <p className="mt-1 text-xs font-medium text-ink-secondary">
                      {conflict.uncertainty_note}
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {conflict.document_ids.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectDoc(id)}
                        className="rounded-md border border-orange-400 bg-white px-2.5 py-0.5 font-mono text-xs font-bold text-orange-950 transition hover:bg-orange-100"
                      >
                        {id}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-ivory-300 bg-white p-5 shadow-soft">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-navy-900">
              <HelpCircle
                className={`h-4 w-4 ${
                  missing.length > 0 ? "text-amber-700" : "text-ink-muted"
                }`}
              />
              Missing Information
            </h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                missing.length > 0
                  ? "border-amber-300 bg-amber-100 text-amber-950"
                  : "border-ivory-300 bg-ivory-200 text-ink-secondary"
              }`}
            >
              {missing.length}
            </span>
          </div>

          {missing.length === 0 ? (
            <p className="text-sm text-ink-secondary">
              Every active policy requirement has an authoritative record available.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {missing.map((field) => (
                <span
                  key={field}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-100 px-3 py-1.5 font-mono text-xs font-bold text-amber-950"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-amber-800" />
                  {field}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Document Lineage & Uncertainty Notes */}
      {(superseded.length > 0 || uncertaintyNotes.length > 0) && (
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-ivory-300 bg-white p-5 shadow-soft">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-navy-900">
                <GitBranch className="h-4 w-4 text-cobalt-700" />
                Document Lineage & Overrides
              </h3>
              <span className="rounded-full border border-ivory-300 bg-ivory-200 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-navy-900">
                {superseded.length}
              </span>
            </div>

            {superseded.length === 0 ? (
              <p className="text-sm text-ink-secondary">
                No documents were overridden.
              </p>
            ) : (
              <div className="space-y-3">
                {superseded.map((item, idx) => {
                  const oldDoc = docsById[item.superseded_doc_id];
                  const isPartial = Boolean(oldDoc?.is_partially_superseded);
                  return (
                    <div
                      key={`${item.superseded_doc_id}-${item.replaced_by_doc_id}-${idx}`}
                      className="rounded-xl border border-ivory-300 bg-ivory-50 p-3.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectDoc(item.superseded_doc_id)}
                          className={`rounded-md border px-2.5 py-0.5 font-mono text-xs font-bold transition ${
                            isPartial
                              ? "border-amber-400 bg-amber-100 text-amber-950 hover:bg-amber-200"
                              : "border-ivory-400 bg-white text-ink-secondary line-through hover:text-navy-900"
                          }`}
                        >
                          {item.superseded_doc_id}
                        </button>
                        <ArrowRight className="h-4 w-4 text-ink-secondary" />
                        <button
                          type="button"
                          onClick={() => onSelectDoc(item.replaced_by_doc_id)}
                          className="rounded-md border border-cobalt-200 bg-cobalt-50 px-2.5 py-0.5 font-mono text-xs font-bold text-cobalt-800 transition hover:bg-cobalt-100"
                        >
                          {item.replaced_by_doc_id}
                        </button>
                        <span
                          className={`ml-auto rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                            isPartial
                              ? "border-amber-300 bg-amber-100 text-amber-950"
                              : "border-ivory-400 bg-ivory-200 text-navy-900"
                          }`}
                        >
                          {isPartial ? "Partial" : "Replaced"}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {item.reason}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-ivory-300 bg-white p-5 shadow-soft">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 font-display text-[15px] font-bold text-navy-900">
                <Info className="h-4 w-4 text-cobalt-700" />
                Uncertainty Notes
              </h3>
              <span className="rounded-full border border-ivory-300 bg-ivory-200 px-2.5 py-0.5 font-mono text-xs font-bold tabular-nums text-navy-900">
                {uncertaintyNotes.length}
              </span>
            </div>

            {uncertaintyNotes.length === 0 ? (
              <p className="text-sm text-ink-secondary">
                No authority, date, or evidence-limit uncertainties reported.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {uncertaintyNotes.map((note, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-cobalt-200 bg-cobalt-50 px-3.5 py-2.5 text-sm font-medium leading-relaxed text-navy-900"
                  >
                    {note}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
