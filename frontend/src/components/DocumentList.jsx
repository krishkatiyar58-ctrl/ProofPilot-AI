import { useEffect, useMemo, useState } from "react";
import {
  Search,
  ChevronDown,
  ChevronUp,
  FileText,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
} from "lucide-react";
import { getDocumentRoleMeta } from "../utils/docBadges.js";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "evidence", label: "Evidence" },
  { key: "final_policy", label: "Final Policy" },
  { key: "correction", label: "Corrections" },
  { key: "draft", label: "Draft" },
  { key: "superseded", label: "Superseded" },
  { key: "partial", label: "Partially Updated" },
  { key: "conflict", label: "Conflict" },
  { key: "unofficial", label: "Unofficial" },
  { key: "irrelevant", label: "Irrelevant" },
];

function matchesFilter(doc, filterKey, roleKey) {
  switch (filterKey) {
    case "evidence":
      return doc.is_evidence;
    case "final_policy":
      return roleKey === "final_policy" || roleKey === "policy_amendment" || roleKey === "policy";
    case "correction":
      return doc.classification === "correction";
    case "draft":
      return roleKey === "draft";
    case "superseded":
      return doc.is_superseded;
    case "partial":
      return doc.is_partially_superseded;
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
  effectivePolicyIds = [],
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

  const enrichedDocs = useMemo(() => {
    return documents.map((doc) => {
      const fullText = rawDocumentsById[doc.id] || doc.preview || "";
      const role = getDocumentRoleMeta(doc, effectivePolicyIds, fullText);
      return { doc, fullText, role };
    });
  }, [documents, effectivePolicyIds, rawDocumentsById]);

  const filterCounts = useMemo(() => {
    const counts = {};
    for (const f of FILTERS) {
      counts[f.key] = enrichedDocs.filter(({ doc, role }) =>
        matchesFilter(doc, f.key, role.key)
      ).length;
    }
    return counts;
  }, [enrichedDocs]);

  const filteredDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedDocs.filter(({ doc, fullText, role }) => {
      if (!matchesFilter(doc, activeFilter, role.key)) return false;
      if (!q) return true;
      return (
        doc.id.toLowerCase().includes(q) ||
        role.label.toLowerCase().includes(q) ||
        doc.classification.toLowerCase().includes(q) ||
        (doc.source_role || "").toLowerCase().includes(q) ||
        fullText.toLowerCase().includes(q)
      );
    });
  }, [enrichedDocs, activeFilter, search]);

  const toggleExpand = (id) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <section className="overflow-hidden rounded-2xl border border-ivory-300 bg-white shadow-soft">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ivory-300 bg-ivory-200 px-5 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <FileText className="h-5 w-5 text-cobalt-700" />
          <div>
            <h3 className="font-display text-base font-bold text-navy-900">
              Document Explorer
            </h3>
            <p className="text-xs font-medium text-ink-secondary">
              Showing{" "}
              <strong className="font-mono tabular-nums text-navy-900">
                {filteredDocs.length}
              </strong>{" "}
              of{" "}
              <strong className="font-mono tabular-nums text-navy-900">
                {documents.length}
              </strong>{" "}
              analyzed documents
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, role, or text..."
            className="w-full rounded-xl border border-ivory-400 bg-white py-2 pl-9 pr-3 text-sm text-navy-900 placeholder-ink-muted outline-none transition focus:border-cobalt-600 focus:ring-2 focus:ring-cobalt-100"
          />
        </div>
      </div>

      <div className="p-5 sm:px-6">
        {/* Filter Pills */}
        <div className="mb-4 flex flex-wrap gap-2">
          {FILTERS.map((filter) => {
            const count = filterCounts[filter.key];
            const isActive = activeFilter === filter.key;
            if (filter.key !== "all" && count === 0 && !isActive) return null;
            return (
              <button
                key={filter.key}
                type="button"
                onClick={() => setActiveFilter(filter.key)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  isActive
                    ? "border-navy-900 bg-navy-900 text-white"
                    : "border-ivory-400 bg-white text-navy-900 hover:bg-ivory-200"
                }`}
              >
                {filter.label}
                <span
                  className={`rounded-full px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums ${
                    isActive
                      ? "bg-white text-navy-900"
                      : "bg-ivory-200 text-navy-900"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Document Cards */}
        {filteredDocs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-ivory-400 bg-ivory-50 px-4 py-10 text-center text-sm font-medium text-ink-secondary">
            No documents match your current search or filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredDocs.map(({ doc, fullText, role }) => {
              const isExpanded = Boolean(expandedIds[doc.id]);
              const isFocused = focusedDocId === doc.id;

              return (
                <article
                  key={doc.id}
                  id={`doc-card-${doc.id}`}
                  className={`overflow-hidden rounded-xl border border-l-4 ${role.accentClass} transition ${
                    isFocused
                      ? "border-cobalt-600 bg-cobalt-50 ring-2 ring-cobalt-200"
                      : doc.is_evidence
                        ? "border-emerald-400 bg-emerald-50"
                        : doc.is_superseded
                          ? "border-ivory-400 bg-ivory-200"
                          : "border-ivory-300 bg-white hover:border-ivory-400"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpand(doc.id)}
                    className="flex w-full items-start justify-between gap-3 p-4 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`font-mono text-sm font-bold ${
                            doc.is_superseded
                              ? "text-ink-secondary line-through"
                              : "text-navy-900"
                          }`}
                        >
                          {doc.id}
                        </span>

                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${role.badgeClass}`}
                        >
                          {role.label}
                        </span>

                        {doc.is_evidence && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-bold text-white">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Evidence
                          </span>
                        )}

                        {doc.is_superseded && (
                          <span className="rounded-full border border-ivory-400 bg-white px-2.5 py-0.5 text-xs font-bold text-navy-900">
                            Superseded
                          </span>
                        )}

                        {doc.is_partially_superseded && (
                          <span
                            className="rounded-full border border-amber-400 bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950"
                            title="Some rules from this document were amended, while other rules remain active."
                          >
                            Partially Updated
                          </span>
                        )}

                        {doc.is_conflicting && (
                          <span className="rounded-full border border-orange-400 bg-orange-100 px-2.5 py-0.5 text-xs font-bold text-orange-950">
                            Conflict
                          </span>
                        )}

                        {doc.is_unofficial && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-900">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            Ignored
                          </span>
                        )}

                        {doc.is_official === true && !doc.is_unofficial && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-ivory-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-navy-900">
                            <ShieldCheck className="h-3.5 w-3.5 text-cobalt-700" />
                            {doc.source_role || "Official"}
                          </span>
                        )}
                      </div>

                      {!isExpanded && (
                        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-secondary">
                          {doc.preview}
                        </p>
                      )}
                    </div>

                    <span className="mt-0.5 shrink-0 text-ink-secondary">
                      {isExpanded ? (
                        <ChevronUp className="h-5 w-5" />
                      ) : (
                        <ChevronDown className="h-5 w-5" />
                      )}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="border-t border-ivory-300 bg-white px-4 py-3.5">
                      <pre className="whitespace-pre-wrap break-words font-sans text-[15px] leading-relaxed text-navy-900">
                        {fullText}
                      </pre>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
