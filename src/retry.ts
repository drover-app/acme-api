const base = 250;

export async function retry<T>(fn: () => Promise<T>, attempts = 5): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return await fn();
    } catch (err) {
      if (attempt >= attempts - 1) throw err;
      const delay = base * 2 ** attempt;
      await sleep(delay);
      attempt += 1;
    }
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
