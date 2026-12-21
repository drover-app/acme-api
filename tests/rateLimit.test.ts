import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiKey, rateLimit } from "../src/middleware/rateLimit";
import { orders } from "../src/routes/orders";
import { invoices } from "../src/routes/invoices";

function makeApp(limit = 3, windowMs = 60_000) {
  let t = 1_000_000;
  const app = new Hono()
    .use("*", rateLimit({ limit, windowMs, key: apiKey, now: () => t }))
    .get("/", (c) => c.text("ok"));
  const hit = (key?: string) =>
    app.request("/", { headers: key ? { authorization: `Bearer ${key}` } : {} });
  return { hit, advance: (ms: number) => (t += ms) };
}

describe("rateLimit middleware", () => {
  it("allows requests up to the limit", async () => {
    const { hit } = makeApp(3);
    for (let i = 0; i < 3; i++) expect((await hit("k1")).status).toBe(200);
  });

  it("returns 429 with Retry-After once over the limit", async () => {
    const { hit, advance } = makeApp(3);
    for (let i = 0; i < 3; i++) await hit("k1");
    advance(15_500);
    const res = await hit("k1");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("45"); // 44.5s left, rounded up
    expect(await res.json()).toEqual({ error: "rate_limited" });
  });

  it("Retry-After is at least 1 second", async () => {
    const { hit, advance } = makeApp(1);
    await hit("k1");
    advance(59_999);
    const res = await hit("k1");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("1");
  });

  it("counts each API key separately", async () => {
    const { hit } = makeApp(2);
    await hit("a");
    await hit("a");
    expect((await hit("a")).status).toBe(429);
    expect((await hit("b")).status).toBe(200);
  });

  it("resets when the window ends", async () => {
    const { hit, advance } = makeApp(2);
    await hit("k1");
    await hit("k1");
    expect((await hit("k1")).status).toBe(429);
    advance(60_000);
    expect((await hit("k1")).status).toBe(200);
  });

  it("rejected requests do not extend the window", async () => {
    const { hit, advance } = makeApp(1);
    await hit("k1");
    for (let i = 0; i < 5; i++) {
      advance(10_000);
      await hit("k1");
    }
    advance(10_000); // 60s after the first request
    expect((await hit("k1")).status).toBe(200);
  });

  it("skips requests without an API key", async () => {
    const { hit } = makeApp(1);
    for (let i = 0; i < 3; i++) expect((await hit()).status).toBe(200);
  });
});

describe("/orders rate limit", () => {
  const get = (key: string) =>
    orders.request("/", { headers: { authorization: `Bearer ${key}` } });

  it("allows 60 requests a minute per API key, then 429", async () => {
    const key = "orders-test-key";
    for (let i = 0; i < 60; i++) expect((await get(key)).status).toBe(200);
    const res = await get(key);
    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
  });

  it("applies to POST too and shares the budget with GET", async () => {
    const key = "orders-post-key";
    for (let i = 0; i < 60; i++) await get(key);
    const res = await orders.request("/", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ customerId: "cus_1", items: [{ sku: "A", qty: 1 }] }),
    });
    expect(res.status).toBe(429);
  });

  it("another key is unaffected", async () => {
    expect((await get("orders-other-key")).status).toBe(200);
  });
});

describe("shared budget across /orders and /invoices", () => {
  const auth = (key: string) => ({ headers: { authorization: `Bearer ${key}` } });

  it("counts requests to both routes against one 60-a-minute budget", async () => {
    const key = "shared-key";
    for (let i = 0; i < 30; i++) expect((await orders.request("/", auth(key))).status).toBe(200);
    for (let i = 0; i < 30; i++) expect((await invoices.request("/", auth(key))).status).toBe(200);

    const fromOrders = await orders.request("/", auth(key));
    const fromInvoices = await invoices.request("/inv_2001", auth(key));
    expect(fromOrders.status).toBe(429);
    expect(fromInvoices.status).toBe(429);
    expect(Number(fromInvoices.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });

  it("using up the budget on /orders blocks /invoices", async () => {
    const key = "shared-orders-only";
    for (let i = 0; i < 60; i++) await orders.request("/", auth(key));
    expect((await invoices.request("/", auth(key))).status).toBe(429);
  });

  it("other keys keep their own budget", async () => {
    expect((await invoices.request("/", auth("shared-other"))).status).toBe(200);
    expect((await orders.request("/", auth("shared-other"))).status).toBe(200);
  });

  it("two keys do not share a budget", async () => {
    const a = "budget-key-a";
    const b = "budget-key-b";

    // Use up all of key A's budget across both routes.
    for (let i = 0; i < 30; i++) await orders.request("/", auth(a));
    for (let i = 0; i < 30; i++) await invoices.request("/", auth(a));
    expect((await orders.request("/", auth(a))).status).toBe(429);

    // Key B still gets its full 60, on both routes.
    for (let i = 0; i < 30; i++) expect((await orders.request("/", auth(b))).status).toBe(200);
    for (let i = 0; i < 30; i++) expect((await invoices.request("/", auth(b))).status).toBe(200);
    expect((await invoices.request("/", auth(b))).status).toBe(429);

    // Key B's requests did not free anything up for key A.
    expect((await invoices.request("/", auth(a))).status).toBe(429);
  });
});

describe("/orders rate limit from config", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("uses the limit and window set in env vars", async () => {
    vi.stubEnv("ORDERS_RATE_LIMIT", "2");
    vi.stubEnv("ORDERS_RATE_WINDOW_MS", "10000");
    vi.resetModules();
    const { orders: configured } = await import("../src/routes/orders");
    const get = () => configured.request("/", { headers: { authorization: "Bearer cfg-key" } });

    expect((await get()).status).toBe(200);
    expect((await get()).status).toBe(200);
    const res = await get();
    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("retry-after"));
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(10);
  });
});
