import { useEffect, useMemo, useState } from "react";
import {
  Search,
  ChevronDown,
  ChevronUp,
  FileText,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "evidence", label: "Evidence" },
  { key: "policy", label: "Policy" },
  { key: "record", label: "Records" },
  { key: "superseded", label: "Superseded" },
  { key: "conflict", label: "Conflict" },
  { key: "unofficial", label: "Unofficial" },
  { key: "irrelevant", label: "Irrelevant" },
];

const CLASSIFICATION_STYLES = {
  policy: "bg-indigo-50 text-indigo-700 border-indigo-200",
  policy_amendment: "bg-violet-50 text-violet-700 border-violet-200",
  student_record: "bg-sky-50 text-sky-700 border-sky-200",
  correction: "bg-teal-50 text-teal-700 border-teal-200",
  unofficial_message: "bg-rose-50 text-rose-700 border-rose-200",
  irrelevant: "bg-slate-100 text-slate-600 border-slate-200",
  unknown: "bg-slate-100 text-slate-600 border-slate-200",
};

function matchesFilter(doc, filterKey) {
  switch (filterKey) {
    case "evidence":
      return doc.is_evidence;
    case "policy":
      return doc.classification === "policy" || doc.classification === "policy_amendment";
    case "record":
      return doc.classification === "student_record" || doc.classification === "correction";
    case "superseded":
      return doc.is_superseded;
    case "conflict":
      return doc.is_conflicting;
    case "unofficial":
      return doc.is_unofficial || doc.classification === "unofficial_message";
    case "irrelevant":
      return doc.classification === "irrelevant";
    default:
      return true;
  }
}

export default function DocumentList({
  documents,
  rawDocumentsById,
  focusedDocId,
  onClearFocus,
}) {
  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState("all");
  const [expandedIds, setExpandedIds] = useState({});

  useEffect(() => {
    if (!focusedDocId) return;
    setActiveFilter("all");
    setSearch("");
    setExpandedIds((prev) => ({ ...prev, [focusedDocId]: true }));

    const timer = setTimeout(() => {
      const el = document.getElementById(`doc-card-${focusedDocId}`);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    }, 60);

    const clearTimer = setTimeout(() => {
      onClearFocus?.();
    }, 2600);

    return () => {
      clearTimeout(timer);
      clearTimeout(clearTimer);
    };
  }, [focusedDocId, onClearFocus]);

  const filterCounts = useMemo(() => {
    const counts = {};
    for (const f of FILTERS) {
      counts[f.key] = documents.filter((d) => matchesFilter(d, f.key)).length;
    }
    return counts;
  }, [documents]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((doc) => {
      if (!matchesFilter(doc, activeFilter)) return false;
      if (!q) return true;
      const fullText = rawDocumentsById[doc.id] || doc.preview || "";
      return (
        doc.id.toLowerCase().includes(q) ||
        doc.classification.toLowerCase().includes(q) ||
        (doc.source_role || "").toLowerCase().includes(q) ||
        fullText.toLowerCase().includes(q)
      );
    });
  }, [documents, activeFilter, search, rawDocumentsById]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-soft sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <FileText className="h-4 w-4 text-indigo-600" />
            Document Explorer
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Showing {filteredDocs.length} of {documents.length} analyzed documents.
          </p>
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, role, or document text..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>
      </div>

      {/* Filter Pills */}
      <div className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((filter) => {
          const isActive = activeFilter === filter.key;
          return (
            <button
              key={filter.key}
              type="button"
              onClick={() => setActiveFilter(filter.key)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${
                isActive
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100"
              }`}
            >
              {filter.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  isActive
                    ? "bg-white/20 text-white"
                    : "bg-slate-200/80 text-slate-700"
                }`}
              >
                {filterCounts[filter.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Document Cards */}
      {filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-xs text-slate-500">
          No documents match the current search or filter.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredDocs.map((doc) => {
            const isExpanded = Boolean(expandedIds[doc.id]);
            const isFocused = focusedDocId === doc.id;
            const fullText = rawDocumentsById[doc.id] || doc.preview;
            const classStyle =
              CLASSIFICATION_STYLES[doc.classification] ||
              CLASSIFICATION_STYLES.unknown;

            return (
              <article
                key={doc.id}
                id={`doc-card-${doc.id}`}
                className={`rounded-xl border transition ${
                  isFocused
                    ? "border-indigo-500 bg-indigo-50/40 ring-2 ring-indigo-200"
                    : doc.is_evidence
                      ? "border-emerald-200 bg-emerald-50/20"
                      : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleExpand(doc.id)}
                  className="flex w-full items-start justify-between gap-3 p-3.5 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-xs font-bold text-slate-900">
                        {doc.id}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${classStyle}`}
                      >
                        {doc.classification.replace(/_/g, " ")}
                      </span>
                      {doc.is_evidence && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                          Evidence
                        </span>
                      )}
                      {doc.is_superseded && (
                        <span className="rounded-full border border-slate-300 bg-slate-200 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-700">
                          Superseded
                        </span>
                      )}
                      {doc.is_partially_superseded && (
                        <span
                          className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800"
                          title="One or more rules/fields were updated by a newer document, while other rules from this document remain active."
                        >
                          Partially Updated
                        </span>
                      )}
                      {doc.is_conflicting && (
                        <span className="rounded-full border border-orange-300 bg-orange-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-orange-800">
                          Conflict
                        </span>
                      )}
                      {doc.is_unofficial && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                          <ShieldAlert className="h-3 w-3" />
                          Unofficial
                        </span>
                      )}
                      {doc.is_official === true && !doc.is_unofficial && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">
                          <ShieldCheck className="h-3 w-3" />
                          {doc.source_role || "Official"}
                        </span>
                      )}
                    </div>

                    {!isExpanded && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {doc.preview}
                      </p>
                    )}
                  </div>

                  <span className="mt-0.5 shrink-0 text-slate-400">
                    {isExpanded ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-slate-200/80 bg-slate-50/70 px-3.5 py-3">
                    <pre className="whitespace-pre-wrap break-words font-sans text-xs leading-relaxed text-slate-800">
                      {fullText}
                    </pre>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
