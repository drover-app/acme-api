import type { Context, MiddlewareHandler } from "hono";
import { config } from "../config";

type Options = {
  /** Requests allowed per key in each window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Returns the key to count against, or undefined to skip limiting. */
  key: (c: Context) => string | undefined;
  /** Clock, injectable for tests. */
  now?: () => number;
};

/**
 * Fixed-window rate limiter kept in memory (per process).
 * Over the limit it answers 429 with Retry-After in whole seconds.
 */
export const rateLimit = ({ limit, windowMs, key, now = Date.now }: Options): MiddlewareHandler => {
  const windows = new Map<string, { count: number; resetAt: number }>();
  let nextSweep = 0;

  return async (c, next) => {
    const k = key(c);
    if (k === undefined) return next();

    const t = now();
    if (t >= nextSweep) {
      for (const [id, w] of windows) if (w.resetAt <= t) windows.delete(id);
      nextSweep = t + windowMs;
    }

    let w = windows.get(k);
    if (!w || w.resetAt <= t) {
      w = { count: 0, resetAt: t + windowMs };
      windows.set(k, w);
    }

    if (w.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((w.resetAt - t) / 1000));
      c.header("Retry-After", String(retryAfter));
      return c.json({ error: "rate_limited" }, 429);
    }

    w.count += 1;
    return next();
  };
};

/** The API key is the bearer token the client sends. */
export const apiKey = (c: Context) => c.req.header("authorization")?.replace("Bearer ", "") || undefined;

/**
 * The one limiter for the API's resource routes (orders, invoices). Routes that use it
 * share one budget per API key, so a key gets `limit` requests per window across all of them.
 */
export const apiRateLimit = rateLimit({ ...config.ordersRateLimit, key: apiKey });
