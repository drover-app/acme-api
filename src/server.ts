import { Hono } from "hono";
import { orders } from "./routes/orders";
import { invoices } from "./routes/invoices";
import { session } from "./auth/session";
import { requestLog } from "./middleware/requestLog";

export const app = new Hono();
app.use("*", requestLog());
app.use("*", session());
app.route("/orders", orders);
app.route("/invoices", invoices);
app.get("/health", (c) => c.json({ ok: true }));

export default { port: 8787, fetch: app.fetch };
