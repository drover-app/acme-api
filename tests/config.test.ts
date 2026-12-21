import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config";

describe("loadConfig", () => {
  it("defaults the orders rate limit to 60 requests per 60 seconds", () => {
    expect(loadConfig({}).ordersRateLimit).toEqual({ limit: 60, windowMs: 60_000 });
  });

  it("reads the limit and window from env vars", () => {
    const cfg = loadConfig({ ORDERS_RATE_LIMIT: "100", ORDERS_RATE_WINDOW_MS: "30000" });
    expect(cfg.ordersRateLimit).toEqual({ limit: 100, windowMs: 30_000 });
  });

  it("treats empty values as unset", () => {
    expect(loadConfig({ ORDERS_RATE_LIMIT: "", ORDERS_RATE_WINDOW_MS: "" }).ordersRateLimit).toEqual({
      limit: 60,
      windowMs: 60_000,
    });
  });

  it.each([
    ["ORDERS_RATE_LIMIT", "abc"],
    ["ORDERS_RATE_LIMIT", "0"],
    ["ORDERS_RATE_LIMIT", "-5"],
    ["ORDERS_RATE_LIMIT", "1.5"],
    ["ORDERS_RATE_WINDOW_MS", "soon"],
    ["ORDERS_RATE_WINDOW_MS", "0"],
  ])("rejects %s=%s", (name, value) => {
    expect(() => loadConfig({ [name]: value })).toThrow(new RegExp(`Invalid config: ${name}`));
  });
});
