import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import DataTable from "@/boots/DataTable/index.vue";
import ResultsTable from "@/components/OutreachResults/ResultsTable.vue";

const counts = (extra = {}) => ({ sent: 0, replied: 0, reply_rate: null, replies: {}, rejected: 0, reject_reasons: {}, bounces: 0, optouts: 0, ...extra });

function mountTable(props) {
  return mount(ResultsTable, {
    props: { labelHeader: "Version", ...props },
    global: { components: { DataTable }, stubs: { RouterLink: { props: ["to"], template: "<a><slot /></a>" }, StatusBadge: { props: ["label", "tone"], template: "<span class='badge'>{{ label }}</span>" } } },
  });
}

describe("ResultsTable (sales funnel F5)", () => {
  const rows = [
    { key: "2", label: "v2", counts: counts({ sent: 40, replied: 6, reply_rate: 15, replies: { interested: 2, not_now: 3, unclassified: 1 }, rejected: 5, reject_reasons: { "Too long": 3, "": 2 }, bounces: 1, optouts: 1 }) },
    { key: "1", label: "v1", counts: counts({ rejected: 1, reject_reasons: { Formal: 1 } }) },
  ];

  it("shows the counts, the reply types and reject reasons as pills, and the total under several rows", () => {
    const wrapper = mountTable({ rows, total: counts({ sent: 40, replied: 6, reply_rate: 15, rejected: 6 }) });
    const first = wrapper.findAll('[data-testid="results-row"]')[0];
    expect(first.find('[data-column="sent"]').text()).toBe("40");
    expect(first.find('[data-column="replied"]').text()).toBe("6 · 15 %");
    expect(first.findAll('[data-column="replies"] .badge').map((badge) => badge.text())).toEqual(["Interested 2", "Not now 3", "No type 1"]);
    expect(first.findAll('[data-column="reasons"] .badge').map((badge) => badge.text())).toEqual(["Too long 3", "No reason given 2"]);
    expect(wrapper.findAll('[data-testid="results-row"]')[1].find('[data-column="replies"]').text()).toBe("—");
    const total = wrapper.get('[data-testid="results-total"]');
    expect(total.find('[data-column="label"]').text()).toBe("Total");
    expect(total.find('[data-column="rejected"]').text()).toContain("6");
  });

  it("leaves the total out under one row and shows lead columns (an A/B arm's draws)", () => {
    const wrapper = mountTable({ rows: [{ ...rows[0], draws: 12 }], total: counts(), leadColumns: [{ key: "draws", label: "Draws" }] });
    expect(wrapper.find('[data-testid="results-total"]').exists()).toBe(false);
    expect(wrapper.get('[data-testid="results-row"] [data-column="draws"]').text()).toBe("12");
  });

  it("folds more than three pills into a +N with the rest in its title", () => {
    const many = counts({ reject_reasons: { a: 4, b: 3, c: 2, d: 1, e: 1 } });
    const wrapper = mountTable({ rows: [{ key: "1", label: "v1", counts: many }] });
    const more = wrapper.get('[data-testid="results-breakdown-more"]');
    expect(more.text()).toBe("outreach.results.more::{\"n\":2}");
    expect(more.attributes("title")).toBe("d: 1\ne: 1");
  });
});
