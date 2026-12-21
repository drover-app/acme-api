import { Hono } from "hono";
import { z } from "zod";
import { retry } from "../retry";
import { db } from "../db";
import { apiRateLimit } from "../middleware/rateLimit";

const NewOrder = z.object({ customerId: z.string(), items: z.array(z.object({ sku: z.string(), qty: z.number().int().positive() })) });

export const orders = new Hono()
  .use("*", apiRateLimit)
  .get("/", async (c) => c.json(await retry(() => db.orders.list())))
  .post("/", async (c) => {
    const body = NewOrder.parse(await c.req.json());
    return c.json(await retry(() => db.orders.create(body)), 201);
  });
