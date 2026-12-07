import { describe, it, expect, vi } from "vitest";
import { mount } from "@vue/test-utils";

const route = vi.hoisted(() => ({ meta: {} }));
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("vue-router", async (original) => ({ ...(await original()), useRoute: () => route, useRouter: () => router }));
vi.mock("@/composables/useIsDesktop", async () => {
  const { ref } = await import("vue");
  return { useIsDesktop: () => ref(false) };
});

import router_ from "@/router";
import DesktopOnly from "@/views/Leads/DesktopOnly.vue";
import BasicButton from "@/boots/BasicButton/index.vue";

const EmptyState = { name: "EmptyState", props: ["title", "message", "icon"], template: "<div data-testid='desktop-only'><slot /></div>" };

// A desk-only screen on a phone leads back with a button: Reports and History to the Pipeline.
describe("Leads → desktop-only screen on a phone", () => {
  it.each(["/crm/reports", "/crm/history"])("%s offers Back to the pipeline as a button", async (path) => {
    route.meta = router_.resolve(path).meta;
    const wrapper = mount(DesktopOnly, { global: { components: { BasicButton }, stubs: { EmptyState, BasicButton }, mocks: { $t: (key) => key } } });
    const back = wrapper.get('[data-testid="desktop-only-back"]');
    expect(back.element.tagName).toBe("BUTTON");
    expect(back.text()).toBe("leads.desktop_only.back_pipeline");
    await back.trigger("click");
    expect(router.push).toHaveBeenCalledWith({ name: "LeadsDealsBoard" });
  });
});
