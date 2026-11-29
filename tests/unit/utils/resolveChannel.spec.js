import { describe, it, expect } from "vitest";
import { resolveChannelIdx } from "@/utils/resolveChannel";

const channels = [{ idx: "shop-a" }, { idx: "shop-b" }];

describe("resolveChannelIdx", () => {
  it("the requested channel (?channel=) wins", () => {
    expect(resolveChannelIdx({ requested: "shop-b", activeIdx: "shop-a", channels })).toBe("shop-b");
  });

  it("falls back to the store's current channel", () => {
    expect(resolveChannelIdx({ activeIdx: "shop-b", channels })).toBe("shop-b");
  });

  it("falls back to the first channel the backend returns", () => {
    expect(resolveChannelIdx({ channels })).toBe("shop-a");
  });

  it("is empty when there is no channel at all (no made-up id)", () => {
    expect(resolveChannelIdx({ channels: [] })).toBe("");
    expect(resolveChannelIdx()).toBe("");
  });
});
