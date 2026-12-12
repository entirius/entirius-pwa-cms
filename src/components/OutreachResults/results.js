import { t, uiLocale } from "@/i18n";
import { replyTypeLabel } from "@/utils/leadsLabels";
import { REPLY_TYPES, replyTone } from "@/utils/leadsOutbound";
import { RANGE_SEPARATOR } from "@/utils/leadsTime";

// Sales funnel F5: the results of outbound mail per template version (communicator `results/`) and, through the same
// table, per A/B arm of a rule (leads `rules/<id>/results/`). `counts` = { sent, replied, reply_rate (percent | null),
// replies_total, replies: { <class> | unclassified: n }, rejected, reject_reasons: { <reason> | "": n }, bounces, optouts }.
export const DEFAULT_DAYS = 30;
export const UNCLASSIFIED = "unclassified";

const DAY_MS = 86400000;
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

// The picker's value for the last `days` days, today included.
export const defaultPeriod = (now = Date.now(), days = DEFAULT_DAYS) =>
  `${isoDay(now - (days - 1) * DAY_MS)}${RANGE_SEPARATOR}${isoDay(now)}`;

// The query of a picked period; one picked day is a range of one day.
export function periodParams(period) {
  const [from, to] = (period || "").split(RANGE_SEPARATOR);
  return { date_from: from || undefined, date_to: to || from || undefined };
}

const percent = (value) => new Intl.NumberFormat(uiLocale(), { maximumFractionDigits: 1 }).format(value);

// "6 · 15 %"; nothing sent: the count alone.
export function repliedText(counts) {
  if (counts.reply_rate === null || counts.reply_rate === undefined) return String(counts.replied ?? 0);
  return `${counts.replied} · ${percent(counts.reply_rate)} %`;
}

// Reply classes in the glossary order, then any class the screen does not know, then the replies without a class.
export function replyItems(replies = {}) {
  const known = REPLY_TYPES.filter((type) => replies[type]);
  const other = Object.keys(replies).filter((key) => !REPLY_TYPES.includes(key) && key !== UNCLASSIFIED && replies[key]);
  const keys = [...known, ...other, ...(replies[UNCLASSIFIED] ? [UNCLASSIFIED] : [])];
  return keys.map((key) => ({
    key,
    label: key === UNCLASSIFIED ? t("outreach.results.unclassified") : replyTypeLabel(key),
    count: replies[key],
    tone: replyTone(key),
  }));
}

// Reject reasons are the reviewers' own words: the most frequent first; "" is a rejection without a reason.
export const reasonItems = (reasons = {}) =>
  Object.entries(reasons)
    .filter(([, count]) => count)
    .sort(([a, x], [b, y]) => y - x || a.localeCompare(b))
    .map(([key, count]) => ({ key, label: key || t("outreach.results.no_reason"), count, tone: "neutral" }));

// The rows of a results answer, newest version first within a template (key, language, audience as the API orders).
export function versionRows(results = [], { withTemplate = true } = {}) {
  const order = (row) => `${row.template_key}\u0000${row.language}\u0000${row.audience}`;
  return [...results]
    .sort((a, b) => order(a).localeCompare(order(b)) || b.version_number - a.version_number)
    .map((row) => ({
      key: String(row.version_id),
      label: withTemplate ? row.template_key : t("outreach.results.version", { n: row.version_number }),
      sub: withTemplate ? versionSub(row) : "",
      templateId: row.template_id,
      counts: row.counts,
    }));
}

function versionSub(row) {
  const language = row.language ? row.language.toUpperCase() : "";
  return [t("outreach.results.version", { n: row.version_number }), language, row.audience].filter(Boolean).join(" · ");
}
