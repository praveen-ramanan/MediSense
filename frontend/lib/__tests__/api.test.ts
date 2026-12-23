import { afterEach, describe, expect, it, vi } from "vitest";
import { api, OFFLINE_MESSAGE } from "@/lib/api";

const answer = (status: number, body: string | null) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
afterEach(() => vi.unstubAllGlobals());

describe("api client", () => {
  it("passes on the server's own message and code", async () => {
    answer(409, JSON.stringify({ code: "confirm_first", message: "Please confirm Coumadn.", request_id: "1" }));
    await expect(api.runCheck("p1")).rejects.toMatchObject({ status: 409, code: "confirm_first", message: "Please confirm Coumadn." });
  });

  it("says the backend is down for a proxy error page or no connection", async () => {
    answer(500, "Internal Server Error");
    await expect(api.state()).rejects.toMatchObject({ code: "offline", message: OFFLINE_MESSAGE });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new TypeError("Failed to fetch"); }));
    await expect(api.state()).rejects.toMatchObject({ status: 0, code: "offline" });
  });

  it("accepts an empty 204 answer", async () => {
    answer(204, null);
    await expect(api.logout()).resolves.toBeUndefined();
  });

  it("escapes what the user typed", async () => {
    answer(200, "[]");
    await api.searchMedicines("a&b=c");
    expect(fetch).toHaveBeenCalledWith("/api/medicines/search?q=a%26b%3Dc", expect.anything());
  });
});
