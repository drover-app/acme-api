import { afterEach, describe, expect, it, vi } from "vitest";
import { db } from "../src/db";
import { invoices } from "../src/routes/invoices";

const auth = (key: string) => ({ headers: { authorization: `Bearer ${key}` } });

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("GET /invoices", () => {
  it("lists invoices", async () => {
    const res = await invoices.request("/", auth("inv-list"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(2);
    expect(body[0]).toMatchObject({ id: "inv_2001", orderId: "ord_1042", status: "paid" });
  });
});

describe("GET /invoices/:id", () => {
  it("returns the invoice", async () => {
    const res = await invoices.request("/inv_2002", auth("inv-get"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      id: "inv_2002",
      orderId: "ord_1043",
      customerId: "cus_91",
      total: 48,
      status: "open",
    });
  });

  it("returns 404 for an unknown id", async () => {
    const res = await invoices.request("/inv_9999", auth("inv-404"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("does not retry a missing invoice", async () => {
    const get = vi.spyOn(db.invoices, "get");
    await invoices.request("/inv_9999", auth("inv-404-retry"));
    expect(get).toHaveBeenCalledTimes(1);
  });
});

describe("/invoices retry", () => {
  it("retries a failing list and then succeeds", async () => {
    vi.useFakeTimers();
    vi.spyOn(db.invoices, "list")
      .mockRejectedValueOnce(new Error("db down"))
      .mockResolvedValueOnce([]);
    const pending = invoices.request("/", auth("inv-retry-list"));
    await vi.runAllTimersAsync();
    const res = await pending;
    expect(res.status).toBe(200);
    expect(db.invoices.list).toHaveBeenCalledTimes(2);
  });

  it("retries a failing get and then succeeds", async () => {
    vi.useFakeTimers();
    const get = vi
      .spyOn(db.invoices, "get")
      .mockRejectedValueOnce(new Error("db down"))
      .mockRejectedValueOnce(new Error("db down"));
    const pending = invoices.request("/inv_2001", auth("inv-retry-get"));
    await vi.runAllTimersAsync();
    const res = await pending;
    expect(res.status).toBe(200);
    expect(get).toHaveBeenCalledTimes(3);
    expect(get).toHaveBeenCalledWith("inv_2001");
  });

  it("returns 500 once retries run out", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const list = vi.spyOn(db.invoices, "list").mockRejectedValue(new Error("db down"));
    const pending = invoices.request("/", auth("inv-retry-fail"));
    await vi.runAllTimersAsync();
    const res = await pending;
    expect(res.status).toBe(500);
    expect(list).toHaveBeenCalledTimes(5);
  });
});

describe("/invoices rate limit", () => {
  it("allows 60 requests a minute per API key across list and get, then 429", async () => {
    const key = "inv-rate";
    for (let i = 0; i < 30; i++) expect((await invoices.request("/", auth(key))).status).toBe(200);
    for (let i = 0; i < 30; i++) expect((await invoices.request("/inv_2001", auth(key))).status).toBe(200);
    const res = await invoices.request("/inv_2001", auth(key));
    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect((await invoices.request("/", auth("inv-rate-other"))).status).toBe(200);
  });
});

describe("/invoices on the server", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("is mounted behind auth and request logging", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(async () => new Response("refreshed-token")));
    const { app } = await import("../src/server");

    expect((await app.request("/invoices")).status).toBe(401);
    const res = await app.request("/invoices/inv_2001", auth("inv-server"));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-request-id")).toBeTruthy();
  });
});
