import { describe, expect, it } from "vitest";
import { poolConfig } from "@/lib/db";

describe("serverless connection pooling", () => {
  it("detects transaction poolers and disables prepared statements", () => {
    const pooled = poolConfig("postgres://u:p@aws-0-eu.pooler.supabase.com:6543/postgres", "production");
    expect(pooled).toMatchObject({ pooled: true, options: { prepare: false, max: 3 } });
  });

  it("keeps direct production pools tiny and dev pools roomy", () => {
    expect(poolConfig("postgres://u:p@db.x.supabase.co:5432/postgres", "production").options).toMatchObject({ prepare: true, max: 2 });
    expect(poolConfig("postgres://u:p@localhost:5432/app", "development").options.max).toBe(10);
    expect(poolConfig("postgres://u:p@localhost:5432/app", "production", 8).options.max).toBe(8);
  });
});
