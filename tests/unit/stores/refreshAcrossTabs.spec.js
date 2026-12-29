import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import axios from "axios";
import Cookies from "universal-cookie";
import { setActivePinia, createPinia } from "pinia";
import { useUserStore } from "@/stores/user";
import { refreshAccessToken } from "@/api/createClient";
import { tokenExpiry } from "@/utils/jwt";
import { jwtExpiringIn } from "../helpers/jwt";

// Tabs share the session cookies. With refresh rotation a token sent by two tabs is refused the second time.
const cookies = new Cookies();
const store = (name, value) => cookies.set(name, value, { path: "/" });
const otherTabRefreshes = () => {
  const token = jwtExpiringIn(300);
  store("token", token);
  store("refresh", "r-2");
  store("expiryDate", tokenExpiry(token));
  return token;
};
const lockHeldBy = (work) => ({ request: vi.fn(async (_name, _options, run) => { await work?.(); return run(); }) });

describe("token refresh across tabs", () => {
  let post;
  beforeEach(() => {
    setActivePinia(createPinia());
    const token = jwtExpiringIn(5);
    useUserStore().setAuth({ token, refresh: "r-1", customer_id: "c-1", expiryDate: tokenExpiry(token) });
    post = vi.spyOn(axios, "post").mockImplementation(async () => ({ data: { access: jwtExpiringIn(300), refresh: "r-3" } }));
  });
  afterEach(() => {
    useUserStore().clearAuth();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, "locks");
  });
  const useLocks = (locks) => Object.defineProperty(navigator, "locks", { value: locks, configurable: true });

  it("takes over the pair another tab stored while this one waited for the lock", async () => {
    let fresh;
    useLocks(lockHeldBy(() => (fresh = otherTabRefreshes())));
    expect(await refreshAccessToken()).toBe(fresh);
    expect(post).not.toHaveBeenCalled();
    expect(useUserStore()).toMatchObject({ token: fresh, refresh: "r-2" });
  });

  it("refreshes itself when nobody else did", async () => {
    useLocks(lockHeldBy());
    await refreshAccessToken();
    expect(post).toHaveBeenCalledTimes(1);
    expect(cookies.get("refresh")).toBe("r-3");
  });

  it("a lock that never frees does not block the refresh", async () => {
    useLocks({ request: vi.fn().mockRejectedValue(new DOMException("timeout", "TimeoutError")) });
    await refreshAccessToken();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("a refused refresh under the lock is sent once and rejects", async () => {
    useLocks(lockHeldBy());
    post.mockRejectedValue(new Error("401"));
    await expect(refreshAccessToken()).rejects.toThrow("401");
    expect(post).toHaveBeenCalledTimes(1);
  });
});
