import type { MiddlewareHandler } from "hono";
import { refreshToken } from "./tokens";

export const session = (): MiddlewareHandler => async (c, next) => {
  const token = c.req.header("authorization")?.replace("Bearer ", "");
  if (!token) return c.json({ error: "unauthorized" }, 401);
  c.set("token", await refreshToken(token));
  await next();
};
