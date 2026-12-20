import {
  CheckCircle2,
  XCircle,
  AlertTriangle,
  HelpCircle,
  ArrowRight,
  GitBranch,
  Info,
} from "lucide-react";

const STATUS_BADGE = {
  pass: {
    label: "Pass",
    classes: "bg-emerald-50 text-emerald-700 border-emerald-200",
    Icon: CheckCircle2,
  },
  fail: {
    label: "Fail",
    classes: "bg-rose-50 text-rose-700 border-rose-200",
    Icon: XCircle,
  },
  conflict: {
    label: "Conflict",
    classes: "bg-orange-50 text-orange-800 border-orange-200",
    Icon: AlertTriangle,
  },
  missing: {
    label: "Missing",
    classes: "bg-amber-50 text-amber-800 border-amber-200",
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

  return (
    <div className="space-y-5">
      {/* Criteria Breakdown Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Eligibility Criteria Breakdown
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Every requirement extracted from the effective placement policy and verified against active records.
            </p>
          </div>
          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
            {criteria.length} rule{criteria.length === 1 ? "" : "s"}
          </span>
        </div>

        {criteria.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
            No authoritative placement policy rules were found in the submitted documents.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <th className="py-2.5 pr-4">Criterion</th>
                  <th className="py-2.5 pr-4">Policy Requirement</th>
                  <th className="py-2.5 pr-4">Resolved Value</th>
                  <th className="py-2.5 pr-4">Status</th>
                  <th className="py-2.5">Source IDs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {criteria.map((item) => {
                  const badge = STATUS_BADGE[item.status] || STATUS_BADGE.missing;
                  const StatusIcon = badge.Icon;
                  return (
                    <tr key={item.criterion_key} className="align-top">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-slate-900">{item.label}</p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {item.criterion_key}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-xs text-slate-700">
                        {item.required_rule}
                      </td>
                      <td className="py-3 pr-4 text-xs font-medium text-slate-800">
                        {item.resolved_value ?? (
                          <span className="italic text-slate-400">Not found</span>
                        )}
                        {item.notes && (
                          <p className="mt-0.5 text-[11px] font-normal text-slate-500">
                            {item.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.classes}`}
                        >
                          <StatusIcon className="h-3.5 w-3.5" />
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {item.evidence_ids.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => onSelectDoc(id)}
                              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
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
      </section>

      {/* Indicators Grid: Conflicts, Missing Info, Superseded Docs */}
      <div className="grid gap-5 md:grid-cols-2">
        {/* Equal-Authority Conflicts */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <AlertTriangle
                className={`h-4 w-4 ${
                  conflicts.length > 0 ? "text-orange-500" : "text-slate-400"
                }`}
              />
              Equal-Authority Conflicts
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                conflicts.length > 0
                  ? "bg-orange-100 text-orange-800"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {conflicts.length}
            </span>
          </div>

          {conflicts.length === 0 ? (
            <p className="text-xs text-slate-500">
              No unresolved equal-authority conflicts detected.
            </p>
          ) : (
            <div className="space-y-2.5">
              {conflicts.map((conflict, idx) => (
                <div
                  key={`${conflict.field_key}-${idx}`}
                  className="rounded-xl border border-orange-200 bg-orange-50/70 p-3 text-xs"
                >
                  <p className="font-semibold text-orange-900">
                    {conflict.scope === "policy" ? "Policy" : "Student Record"}:{" "}
                    <code className="font-mono">{conflict.field_key}</code>
                  </p>
                  <p className="mt-1 text-orange-800">{conflict.description}</p>
                  {conflict.uncertainty_note && (
                    <p className="mt-1 text-[11px] text-orange-700/90">
                      {conflict.uncertainty_note}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {conflict.document_ids.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectDoc(id)}
                        className="rounded border border-orange-300 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-orange-900 transition hover:bg-orange-100"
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

        {/* Missing Information */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <HelpCircle
                className={`h-4 w-4 ${
                  missing.length > 0 ? "text-amber-500" : "text-slate-400"
                }`}
              />
              Missing Information
            </h3>
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                missing.length > 0
                  ? "bg-amber-100 text-amber-800"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {missing.length}
            </span>
          </div>

          {missing.length === 0 ? (
            <p className="text-xs text-slate-500">
              All policy requirements have an authoritative record available.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {missing.map((field) => (
                <span
                  key={field}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 font-mono text-xs font-semibold text-amber-900"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-amber-600" />
                  {field}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Superseded Documents & Uncertainty Notes */}
      {(superseded.length > 0 || uncertaintyNotes.length > 0) && (
        <div className="grid gap-5 md:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <GitBranch className="h-4 w-4 text-indigo-600" />
                Superseded Documents
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {superseded.length}
              </span>
            </div>

            {superseded.length === 0 ? (
              <p className="text-xs text-slate-500">No documents were replaced.</p>
            ) : (
              <div className="space-y-2.5">
                {superseded.map((item, idx) => (
                  <div
                    key={`${item.superseded_doc_id}-${item.replaced_by_doc_id}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectDoc(item.superseded_doc_id)}
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-500 line-through hover:text-slate-900"
                      >
                        {item.superseded_doc_id}
                      </button>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                      <button
                        type="button"
                        onClick={() => onSelectDoc(item.replaced_by_doc_id)}
                        className="rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 hover:bg-indigo-100"
                      >
                        {item.replaced_by_doc_id}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-600">{item.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Info className="h-4 w-4 text-sky-600" />
                Uncertainty Notes
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                {uncertaintyNotes.length}
              </span>
            </div>

            {uncertaintyNotes.length === 0 ? (
              <p className="text-xs text-slate-500">
                No authority, date, or evidence-limit uncertainties reported.
              </p>
            ) : (
              <ul className="space-y-2">
                {uncertaintyNotes.map((note, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-sky-200 bg-sky-50/70 px-3 py-2 text-xs text-sky-900"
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
