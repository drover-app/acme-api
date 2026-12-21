import { z } from "zod";

const Env = z.object({
  /** Requests allowed per API key in each rate-limit window. */
  ORDERS_RATE_LIMIT: z.coerce.number().int().positive().default(60),
  /** Rate-limit window length in milliseconds. */
  ORDERS_RATE_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
});

export type Config = {
  ordersRateLimit: { limit: number; windowMs: number };
};

/** Reads config from env vars; unset or empty values fall back to defaults, invalid ones throw. */
export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ""));
  const parsed = Env.safeParse(cleaned);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid config: ${problems}`);
  }
  return {
    ordersRateLimit: { limit: parsed.data.ORDERS_RATE_LIMIT, windowMs: parsed.data.ORDERS_RATE_WINDOW_MS },
  };
}

export const config = loadConfig();
