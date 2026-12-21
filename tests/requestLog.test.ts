import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestLog, type RequestLogEntry } from "../src/middleware/requestLog";

function makeApp() {
  const entries: RequestLogEntry[] = [];
  let t = 0;
  let n = 0;
  const app = new Hono<{ Variables: { requestId: string } }>()
    .use(
      "*",
      requestLog({
        log: (e) => entries.push(e),
        generateId: () => `gen-${++n}`,
        now: () => t,
      }),
    )
    .get("/ok", (c) => {
      t += 12.345;
      return c.json({ id: c.get("requestId") });
    })
    .post("/created", (c) => c.json({}, 201))
    .get("/boom", () => {
      throw new Error("boom");
    });
  return { app, entries };
}

describe("requestLog middleware", () => {
  it("logs method, path, status, duration and request id", async () => {
    const { app, entries } = makeApp();
    await app.request("/ok?x=1");
    expect(entries).toEqual([
      { requestId: "gen-1", method: "GET", path: "/ok", status: 200, durationMs: 12.35 },
    ]);
  });

  it("returns the request id in X-Request-Id and exposes it to handlers", async () => {
    const { app } = makeApp();
    const res = await app.request("/ok");
    expect(res.headers.get("x-request-id")).toBe("gen-1");
    expect(await res.json()).toEqual({ id: "gen-1" });
  });

  it("gives each request its own id", async () => {
    const { app, entries } = makeApp();
    await app.request("/ok");
    await app.request("/ok");
    expect(entries.map((e) => e.requestId)).toEqual(["gen-1", "gen-2"]);
  });

  it("reuses a valid incoming X-Request-Id", async () => {
    const { app, entries } = makeApp();
    const res = await app.request("/ok", { headers: { "x-request-id": "abc-123_x.y" } });
    expect(res.headers.get("x-request-id")).toBe("abc-123_x.y");
    expect(entries[0].requestId).toBe("abc-123_x.y");
  });

  it.each([
    ["contains spaces and quotes", 'evil" "status":200'],
    ["too long", "a".repeat(129)],
  ])("replaces an incoming id that %s", async (_label, bad) => {
    const { app, entries } = makeApp();
    const res = await app.request("/ok", { headers: { "x-request-id": bad } });
    expect(res.headers.get("x-request-id")).toBe("gen-1");
    expect(entries[0].requestId).toBe("gen-1");
  });

  it("logs non-200 statuses, 404s and thrown errors", async () => {
    const { app, entries } = makeApp();
    // Hono's default onError prints the thrown error; keep test output clean.
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    await app.request("/created", { method: "POST" });
    await app.request("/missing");
    const res = await app.request("/boom");
    expect(res.status).toBe(500);
    expect(res.headers.get("x-request-id")).toBe("gen-3");
    expect(entries.map((e) => [e.method, e.path, e.status])).toEqual([
      ["POST", "/created", 201],
      ["GET", "/missing", 404],
      ["GET", "/boom", 500],
    ]);
    err.mockRestore();
  });

  it("defaults to one JSON line on stdout with a UUID", async () => {
    const out = vi.spyOn(console, "log").mockImplementation(() => {});
    const app = new Hono().use("*", requestLog()).get("/", (c) => c.text("ok"));
    const res = await app.request("/");
    expect(out).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(out.mock.calls[0][0] as string);
    expect(entry).toMatchObject({ method: "GET", path: "/", status: 200 });
    expect(entry.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers.get("x-request-id")).toBe(entry.requestId);
    out.mockRestore();
  });
});

describe("server wiring", () => {
  let out: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    out = vi.spyOn(console, "log").mockImplementation(() => {});
    // session() refreshes the token against the auth service; keep tests offline.
    vi.stubGlobal("fetch", vi.fn(async () => new Response("refreshed-token")));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const logged = () => out.mock.calls.map((call) => JSON.parse(call[0] as string));
  const auth = { authorization: "Bearer wiring-test-key" };

  it.each([
    ["GET", "/health"],
    ["GET", "/orders"],
  ])("logs %s %s with a request id", async (method, path) => {
    const { app } = await import("../src/server");
    const res = await app.request(path, { method, headers: auth });
    expect(res.status).toBe(200);
    const id = res.headers.get("x-request-id");
    expect(id).toBeTruthy();
    expect(logged()).toEqual([expect.objectContaining({ requestId: id, method, path, status: 200 })]);
  });

  it("logs POST /orders", async () => {
    const { app } = await import("../src/server");
    const res = await app.request("/orders", {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify({ customerId: "cus_1", items: [{ sku: "A", qty: 1 }] }),
    });
    expect(res.status).toBe(201);
    expect(logged()).toEqual([expect.objectContaining({ method: "POST", path: "/orders", status: 201 })]);
  });

  it("logs requests rejected by auth, with a request id", async () => {
    const { app } = await import("../src/server");
    const res = await app.request("/orders");
    expect(res.status).toBe(401);
    expect(res.headers.get("x-request-id")).toBeTruthy();
    expect(logged()).toEqual([expect.objectContaining({ path: "/orders", status: 401 })]);
  });
});
