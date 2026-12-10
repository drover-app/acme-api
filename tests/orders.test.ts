import { describe, expect, it } from "vitest";
import { db } from "../src/db";

describe("orders", () => {
  it("lists orders", async () => {
    expect(await db.orders.list()).toHaveLength(1);
  });
});
