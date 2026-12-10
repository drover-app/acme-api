import { Hono } from "hono";
import { orders } from "./routes/orders";
import { session } from "./auth/session";

const app = new Hono();
app.use("*", session());
app.route("/orders", orders);
app.get("/health", (c) => c.json({ ok: true }));

export default { port: 8787, fetch: app.fetch };
