/**
 * High-contrast, solid-background role labels and styles for analyzed documents,
 * derived strictly from backend DocumentOverview fields + effective_policy_ids.
 */
export function getDocumentRoleMeta(doc, effectivePolicyIds = [], fullText = "") {
  const isFinalPolicy =
    doc.classification === "policy" &&
    !doc.is_superseded &&
    (effectivePolicyIds.includes(doc.id) || /\bfinal\b/i.test(fullText));

  const isDraft =
    doc.classification === "policy" &&
    doc.is_superseded &&
    /\bdraft\b/i.test(fullText);

  if (doc.is_unofficial || doc.classification === "unofficial_message") {
    return {
      key: "unofficial",
      label: "Unofficial Message",
      badgeClass: "border-rose-300 bg-rose-100 text-rose-900",
      accentClass: "border-l-rose-600",
    };
  }

  if (doc.classification === "policy_amendment") {
    return {
      key: "policy_amendment",
      label: "Policy Amendment",
      badgeClass: "border-violet-300 bg-violet-100 text-violet-900",
      accentClass: "border-l-violet-600",
    };
  }

  if (doc.classification === "correction") {
    return {
      key: "correction",
      label: "Official Correction",
      badgeClass: "border-teal-300 bg-teal-100 text-teal-900",
      accentClass: "border-l-teal-600",
    };
  }

  if (isDraft) {
    return {
      key: "draft",
      label: "Draft Policy",
      badgeClass: "border-ivory-400 bg-ivory-200 text-navy-900",
      accentClass: "border-l-stone-500",
    };
  }

  if (isFinalPolicy) {
    return {
      key: "final_policy",
      label: "Final Policy",
      badgeClass: "border-cobalt-200 bg-cobalt-100 text-cobalt-800",
      accentClass: "border-l-cobalt-700",
    };
  }

  if (doc.classification === "policy") {
    return {
      key: "policy",
      label: "Policy",
      badgeClass: "border-cobalt-200 bg-cobalt-100 text-cobalt-800",
      accentClass: "border-l-cobalt-600",
    };
  }

  if (doc.classification === "student_record") {
    return {
      key: "student_record",
      label: "Official Record",
      badgeClass: "border-sky-300 bg-sky-100 text-sky-900",
      accentClass: "border-l-sky-600",
    };
  }

  return {
    key: "irrelevant",
    label: doc.classification === "unknown" ? "Unclassified" : "Irrelevant",
    badgeClass: "border-ivory-300 bg-ivory-200 text-ink-secondary",
    accentClass: "border-l-stone-400",
  };
}
