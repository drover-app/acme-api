const cache = new Map<string, { value: string; expires: number }>();

export async function refreshToken(token: string): Promise<string> {
  const hit = cache.get(token);
  if (hit && hit.expires > Date.now()) return hit.value;
  const fresh = await fetch("https://auth.acme.example/refresh", { method: "POST", body: token }).then((r) => r.text());
  cache.set(token, { value: fresh, expires: Date.now() + 5 * 60_000 });
  return fresh;
}
