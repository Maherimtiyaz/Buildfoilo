import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { setupTestDb, resetTables } from "../helpers/db";
import { schema } from "@/lib/db";
import { rateLimit, purgeRateLimits } from "@/lib/security/rate-limit";
import { listSessions, revokeOtherSessions, revokeSession } from "@/lib/auth/session";
import { sha256 } from "@/lib/security/crypto";
import { createUserWithPassword } from "@/services/user.service";
import { importDemoRepositories } from "@/services/repository.service";
import { getProjectTechnologies, importRepositoriesAsProjects, listProjects, reorderProjects, syncProjectTechnologies, updateProject } from "@/services/project.service";
import { setHighlightedTechnologies } from "@/services/technology.service";
import type { Database } from "@/lib/db/types";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => ({ db, close } = await setupTestDb()));
afterAll(async () => close());
beforeEach(async () => {
  await resetTables(db);
  await db.delete(schema.rateLimits);
});

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe("shared rate limiter", () => {
  it("counts in the database, isolates keys, resets after the window and stores hashed keys", async () => {
    for (let i = 0; i < 3; i++) expect((await rateLimit("login:1.2.3.4", 3, 200)).allowed).toBe(true);
    expect((await rateLimit("login:1.2.3.4", 3, 200)).allowed).toBe(false);
    expect((await rateLimit("login:5.6.7.8", 3, 200)).allowed).toBe(true);

    const rows = await db.select().from(schema.rateLimits);
    expect(rows.map((r) => r.key)).toContain(sha256("login:1.2.3.4"));
    expect(rows.some((r) => r.key.includes("1.2.3.4"))).toBe(false);

    await sleep(250);
    const after = await rateLimit("login:1.2.3.4", 3, 200);
    expect(after).toMatchObject({ allowed: true, remaining: 2 });
  });

  it("purges stale counters", async () => {
    await rateLimit("old", 1, 1000);
    await db.update(schema.rateLimits).set({ windowStart: new Date(Date.now() - 3 * 86400_000) });
    await purgeRateLimits();
    expect(await db.select().from(schema.rateLimits)).toHaveLength(0);
  });
});

describe("session management", () => {
  it("lists live sessions and revokes one or all others", async () => {
    const user = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    const other = await createUserWithPassword({ name: "B", email: "b@example.com", password: "password1234" });
    const future = new Date(Date.now() + 86400_000);
    const [s1, s2, s3] = await db
      .insert(schema.sessions)
      .values([
        { userId: user.id, tokenHash: "h1", expiresAt: future },
        { userId: user.id, tokenHash: "h2", expiresAt: future },
        { userId: user.id, tokenHash: "h3", expiresAt: future },
      ])
      .returning();
    await db.insert(schema.sessions).values([
      { userId: user.id, tokenHash: "expired", expiresAt: new Date(Date.now() - 1000) },
      { userId: other.id, tokenHash: "other", expiresAt: future },
    ]);

    expect((await listSessions(user.id)).map((s) => s.id).sort()).toEqual([s1!.id, s2!.id, s3!.id].sort());
    expect(await revokeSession(other.id, s1!.id)).toBe(false); // can't revoke someone else's session
    expect(await revokeSession(user.id, s3!.id)).toBe(true);
    await revokeOtherSessions(user.id, s1!.id);
    expect((await listSessions(user.id)).map((s) => s.id)).toEqual([s1!.id]);
    expect(await listSessions(other.id)).toHaveLength(1);
  });
});

describe("batched writes", () => {
  it("syncs technologies in bulk, keeps user techs and highlights, and reorders in one statement", async () => {
    const user = await createUserWithPassword({ name: "A", email: "a@example.com", password: "password1234" });
    await importDemoRepositories(user.id);
    const repos = await db.select().from(schema.repositories).where(eq(schema.repositories.userId, user.id));
    const projects = await importRepositoriesAsProjects(user.id, repos.map((r) => r.id));
    const p = projects[0]!;

    await syncProjectTechnologies(p.id, [
      { name: "React", category: "frontend", source: "detected", confidence: 1, evidence: "package.json" },
      { name: "react", category: "frontend", source: "ai", confidence: 0.6, evidence: null }, // duplicate, different case
      { name: "Redis", category: "database", source: "ai", confidence: 0.6, evidence: null },
    ]);
    await updateProject(user.id, p.id, { customTechnologies: ["Figma"], highlightedTechnologies: ["redis"] });
    await syncProjectTechnologies(p.id, [{ name: "React", category: "frontend", source: "detected", confidence: 1, evidence: "package.json" }, { name: "Redis", category: "database", source: "detected", confidence: 1, evidence: "compose" }]);

    const techs = await getProjectTechnologies([p.id]);
    expect(techs.map((t) => t.name).sort()).toEqual(["Figma", "React", "Redis"]);
    expect(techs.find((t) => t.name === "Redis")).toMatchObject({ highlighted: true, source: "detected" });
    expect(techs.find((t) => t.name === "Figma")?.source).toBe("user");

    await setHighlightedTechnologies(user.id, ["React"]);
    const after = await getProjectTechnologies([p.id]);
    expect(after.filter((t) => t.highlighted).map((t) => t.name)).toEqual(["React"]);

    const reversed = [...projects].reverse().map((x) => x.id);
    await reorderProjects(user.id, reversed);
    expect((await listProjects(user.id)).map((x) => x.id)).toEqual(reversed);
  });
});
