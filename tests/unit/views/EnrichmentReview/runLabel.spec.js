import { PRODUCT } from "../../../fixtures/dataset";
import { describe, it, expect, vi, beforeEach } from "vitest";

const mockGetProposals = vi.fn();
vi.mock("@/api/enrichment/api", () => ({ GET_Proposals: (...a) => mockGetProposals(...a) }));

import {
  loadProductNames, noteProductNames, resetProductNames, runName, runScope, runTitle,
} from "@/views/EnrichmentReview/runLabel";

const WORKERS = [{ key: "pim.writer", label: "Product writer" }];
const TEMPLATES = [{ key: "desc", label: "Opis produktu" }];
const run = (refs, over = {}) => ({ id: 7, type: "pim.writer", params: { template: "desc" }, scope_spec: { mode: "list", refs }, ...over });

describe("runLabel", () => {
  beforeEach(() => {
    resetProductNames();
    mockGetProposals.mockReset();
  });

  it("names what ran: its template, else its worker, else a plain AI task — never a key", () => {
    expect(runName(run([]), WORKERS, TEMPLATES)).toBe("Opis produktu");
    expect(runName(run([], { params: {} }), WORKERS, TEMPLATES)).toBe("Product writer");
    expect(runName({ type: "x.unknown", params: {} })).toBe("AI task");
  });

  it("names what it covered: one product by name (else its SKU), several by their count", () => {
    expect(runScope(run([PRODUCT.first.sku]))).toBe(PRODUCT.first.sku);
    noteProductNames([{ subject_ref: PRODUCT.first.sku, subject_label: PRODUCT.first.name }, { subject_ref: PRODUCT.second.sku, subject_label: PRODUCT.second.sku }]);
    expect(runScope(run([PRODUCT.first.sku]))).toBe(PRODUCT.first.name);
    expect(runScope(run([PRODUCT.second.sku]))).toBe(PRODUCT.second.sku);
    expect(runScope(run(["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"]))).toBe("12 products");
  });

  it("an article's topic, a rule's run, a Studio step's ref never shown", () => {
    expect(runScope({ params: { brief: { topic: "Crew bunks" } }, scope_spec: { refs: ["run:abc"] } })).toBe("Crew bunks");
    expect(runScope({ params: { spawn_rule: "fill-desc" }, scope_spec: { mode: "gap" } })).toBe("Started by a rule");
    expect(runScope({ params: {}, scope_spec: { refs: ["run:abc"] } })).toBe("");
  });

  it("reads as one line: what ran · what it covered", () => {
    noteProductNames([{ subject_ref: PRODUCT.first.sku, subject_label: PRODUCT.first.name }]);
    expect(runTitle(run([PRODUCT.first.sku]), WORKERS, TEMPLATES)).toBe(`Opis produktu · ${PRODUCT.first.name}`);
    expect(runTitle({ type: "x", params: {}, scope_spec: { mode: "gap" } })).toBe("AI task");
  });

  it("asks one proposal of each one-product run whose product is not named yet, once", async () => {
    mockGetProposals.mockResolvedValue({ data: { results: [{ subject_ref: PRODUCT.third.sku, subject_label: PRODUCT.third.name }] } });
    noteProductNames([{ subject_ref: PRODUCT.first.sku, subject_label: PRODUCT.first.name }]);
    const tasks = [run([PRODUCT.first.sku]), run([PRODUCT.third.sku], { id: 8 }), run([PRODUCT.third.sku], { id: 9 }), run(["A", "B"], { id: 10 })];
    await loadProductNames(tasks);
    await loadProductNames(tasks);

    expect(mockGetProposals.mock.calls).toEqual([[{ task: 8, status: "all", page_size: 1 }]]);
    expect(runScope(run([PRODUCT.third.sku]))).toBe(PRODUCT.third.name);
  });

  it("a failed ask is asked again next time", async () => {
    mockGetProposals.mockRejectedValueOnce(new Error("Network Error")).mockResolvedValue({ data: { results: [] } });
    await loadProductNames([run([PRODUCT.fourth.sku])]);
    await loadProductNames([run([PRODUCT.fourth.sku])]);
    expect(mockGetProposals).toHaveBeenCalledTimes(2);
    expect(runScope(run([PRODUCT.fourth.sku]))).toBe(PRODUCT.fourth.sku);
  });
});
