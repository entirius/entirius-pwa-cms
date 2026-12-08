import { describe, it, expect } from "vitest";
import { defaultPeriod, periodParams, reasonItems, repliedText, replyItems, versionRows } from "@/components/OutreachResults/results";
import { RANGE_SEPARATOR } from "@/utils/leadsTime";

const counts = (extra = {}) => ({ sent: 0, replied: 0, reply_rate: null, replies: {}, rejected: 0, reject_reasons: {}, bounces: 0, optouts: 0, ...extra });

describe("Outreach results helpers (sales funnel F5)", () => {
  it("defaults to the last 30 days, today included, and reads a period as inclusive days", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    expect(defaultPeriod(now)).toBe(`2026-11-09${RANGE_SEPARATOR}2026-12-08`);
    expect(periodParams(`2026-11-09${RANGE_SEPARATOR}2026-12-08`)).toEqual({ date_from: "2026-11-09", date_to: "2026-12-08" });
    expect(periodParams("2026-12-01")).toEqual({ date_from: "2026-12-01", date_to: "2026-12-01" });
    expect(periodParams("")).toEqual({ date_from: undefined, date_to: undefined });
  });

  it("writes replied with the rate, the count alone when nothing was sent", () => {
    expect(repliedText(counts({ sent: 40, replied: 6, reply_rate: 15 }))).toBe("6 · 15 %");
    expect(repliedText(counts({ sent: 3, replied: 1, reply_rate: 33.33 }))).toBe("1 · 33.3 %");
    expect(repliedText(counts())).toBe("0");
  });

  it("orders reply types by the glossary, unknown classes after them, no type last", () => {
    const items = replyItems({ unclassified: 2, not_now: 3, interested: 1, brand_new: 1, unclear: 0 });
    expect(items.map((item) => item.key)).toEqual(["interested", "not_now", "brand_new", "unclassified"]);
    expect(items.map((item) => item.label)).toEqual(["Interested", "Not now", "brand_new", "No type"]);
    expect(items[0]).toMatchObject({ count: 1, tone: "positive" });
  });

  it("lists reject reasons by frequency and names the blank reason", () => {
    expect(reasonItems({ "": 2, "Too long": 3, Formal: 2 }).map((item) => [item.label, item.count])).toEqual([
      ["Too long", 3],
      ["No reason given", 2],
      ["Formal", 2],
    ]);
  });

  it("puts the newest version first within a template and keeps templates apart", () => {
    const row = (template_key, version_number, language = "pl", audience = "") => ({
      template_id: template_key.length,
      template_key,
      language,
      audience,
      version_id: version_number * 10 + template_key.length,
      version_number,
      counts: counts(),
    });
    const rows = versionRows([row("intro", 1), row("intro", 3), row("audit", 2, "en", "RETAILER")]);
    expect(rows.map((r) => [r.label, r.sub])).toEqual([
      ["audit", "v2 · EN · RETAILER"],
      ["intro", "v3 · PL"],
      ["intro", "v1 · PL"],
    ]);
    expect(versionRows([row("intro", 1), row("intro", 2)], { withTemplate: false }).map((r) => [r.label, r.sub])).toEqual([
      ["v2", ""],
      ["v1", ""],
    ]);
  });
});
