import { describe, it, expect } from "vitest";
import { resolveChannelIdx } from "@/utils/resolveChannel";

describe("resolveChannelIdx", () => {
  it("the requested channel (?channel=) wins", () => {
    expect(resolveChannelIdx({ requested: "shop-b", activeIdx: "shop-a" })).toBe("shop-b");
  });

  it("falls back to the store's active channel", () => {
    expect(resolveChannelIdx({ activeIdx: "shop-a" })).toBe("shop-a");
  });
});
