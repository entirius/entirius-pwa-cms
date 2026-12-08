import { t, uiLocale } from "@/i18n";

// Sales funnel F9: the prompt workbench of the template screen — drafts for several companies side by side, on the
// prompt as edited (nothing saved). Pure helpers; TemplateWorkbench.vue does the requests.
export const MAX_COMPANIES = 5;
export const SAMPLE_SIZES = [2, 3, 4, 5];
export const DEFAULT_SAMPLE = 3;

// The fields of a template version the preview can take unsaved.
const VERSION_FIELDS = ["subject", "body", "json_schema", "model"];

// The edited fields that differ from the saved version, as `version` of a preview; null when nothing changed (the
// request then has no `version`, which an older communicator also accepts). `json_schema: null` clears the schema.
export function versionChanges(draft, saved) {
  const same = (name) => JSON.stringify(draft[name] ?? null) === JSON.stringify(saved[name] ?? null);
  const changed = VERSION_FIELDS.filter((name) => name in draft && !same(name));
  return changed.length ? Object.fromEntries(changed.map((name) => [name, draft[name] ?? null])) : null;
}

// The placeholder names a text needs (`{company.name}` and `{attr[x]}` need `company` / `attr`); `{{` is a brace.
export function placeholderNames(...texts) {
  const names = new Set();
  for (const text of texts) {
    for (const match of String(text || "").replace(/\{\{|\}\}/g, "").matchAll(/\{([^{}]*)\}/g)) {
      const root = match[1].split(/[.[!:]/, 1)[0].trim();
      if (root) names.add(root);
    }
  }
  return [...names];
}

// A manual context to start from: every placeholder of the prompt with an empty value.
export const contextSkeleton = (names) => JSON.stringify(Object.fromEntries(names.map((name) => [name, ""])), null, 2);

// The context textarea: empty = {}; otherwise a JSON object.
export function parseContext(text) {
  if (!String(text || "").trim()) return { value: {} };
  try {
    const value = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? { value } : { error: t("communicator.workbench.context_object") };
  } catch (err) {
    return { error: `${t("communicator.template.schema_invalid")}: ${err.message}` };
  }
}

// The six values today's preview built in the browser from a company card: the path of a CRM without `draft-preview/`.
export function legacyContext(company) {
  const contact = (company.contacts || []).find((c) => c.is_primary) || company.contacts?.[0] || {};
  const { name, domain, platform, industry, hooks } = company;
  return { company_name: name, domain, platform, industry, hooks, first_name: contact.first_name || "" };
}

const known = (value) => value !== null && value !== undefined && value !== "";
const integer = (value) => new Intl.NumberFormat(uiLocale()).format(value);

// The toolbox reports the cost of one call in fractions of a cent: two significant digits, never rounded to $0.00.
export function costText(cost) {
  if (!known(cost) || Number.isNaN(Number(cost))) return "";
  const value = Number(cost);
  const digits = value > 0 && value < 0.01 ? { maximumSignificantDigits: 2 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
  return new Intl.NumberFormat(uiLocale(), { style: "currency", currency: "USD", currencyDisplay: "narrowSymbol", ...digits }).format(value);
}

// "fake-chat · 120 in / 80 out tokens · $0.00022"; a static template (no model, no usage) says so.
export function usageText(preview) {
  if (!preview.model) return t("communicator.workbench.static");
  const usage = preview.usage || {};
  const tokens = known(usage.input_tokens) || known(usage.output_tokens)
    ? t("communicator.workbench.tokens", { input: integer(usage.input_tokens ?? 0), output: integer(usage.output_tokens ?? 0) })
    : "";
  return [preview.model, tokens, costText(preview.cost ?? usage.cost)].filter(Boolean).join(" · ");
}

// The body as paragraphs, the way a mail reads.
export const paragraphs = (text) => String(text || "").split(/\n\s*\n/).filter((part) => part.trim());
