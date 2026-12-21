import { Hono } from "hono";
import { retry } from "../retry";
import { db } from "../db";
import { apiRateLimit } from "../middleware/rateLimit";

export const invoices = new Hono()
  .use("*", apiRateLimit)
  .get("/", async (c) => c.json(await retry(() => db.invoices.list())))
  .get("/:id", async (c) => {
    const invoice = await retry(() => db.invoices.get(c.req.param("id")));
    if (!invoice) return c.json({ error: "not_found" }, 404);
    return c.json(invoice);
  });
