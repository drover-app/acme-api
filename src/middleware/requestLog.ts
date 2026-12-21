import type { MiddlewareHandler } from "hono";

export type RequestLogEntry = {
  requestId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
};

type Options = {
  /** Where log lines go. Defaults to one JSON line on stdout. */
  log?: (entry: RequestLogEntry) => void;
  /** Id generator, injectable for tests. */
  generateId?: () => string;
  /** Clock, injectable for tests. */
  now?: () => number;
};

export const REQUEST_ID_HEADER = "X-Request-Id";

// Accept a caller's id only if it is short and plain, so it can't forge log lines.
const VALID_ID = /^[A-Za-z0-9._-]{1,128}$/;

/**
 * Gives every request an id (reusing a valid incoming X-Request-Id), exposes it as
 * c.get("requestId") and in the response header, and logs one line when the response is ready.
 */
export const requestLog = ({
  log = (entry) => console.log(JSON.stringify(entry)),
  generateId = () => crypto.randomUUID(),
  now = () => performance.now(),
}: Options = {}): MiddlewareHandler => async (c, next) => {
  const incoming = c.req.header(REQUEST_ID_HEADER);
  const requestId = incoming && VALID_ID.test(incoming) ? incoming : generateId();
  c.set("requestId", requestId);
  const start = now();

  await next();

  c.res.headers.set(REQUEST_ID_HEADER, requestId);
  log({
    requestId,
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    durationMs: Math.round((now() - start) * 100) / 100,
  });
};
