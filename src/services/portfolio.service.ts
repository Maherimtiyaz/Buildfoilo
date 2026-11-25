import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { db, schema } from "@/lib/db";
import type { Portfolio, PortfolioSection, User } from "@/lib/db/schema";
import { ApiError } from "@/lib/http";
import type { PortfolioSectionType, PortfolioUpdate } from "@/schemas";
import { invalidatePublicPortfolio } from "@/lib/cache";

export const DEFAULT_SECTIONS: { type: PortfolioSectionType; title: string }[] = [
  { type: "about", title: "About" },
  { type: "featured", title: "Featured work" },
  { type: "projects", title: "Projects" },
  { type: "stack", title: "Technology" },
  { type: "contributions", title: "Highlights" },
  { type: "activity", title: "GitHub activity" },
  { type: "experience", title: "Experience" },
  { type: "contact", title: "Contact" },
];

export async function ensurePortfolio(userId: string): Promise<Portfolio> {
  const [existing] = await db().select().from(schema.portfolios).where(eq(schema.portfolios.userId, userId));
  if (existing) return existing;
  const [created] = await db().insert(schema.portfolios).values({ userId }).onConflictDoNothing().returning();
  if (!created) {
    const [again] = await db().select().from(schema.portfolios).where(eq(schema.portfolios.userId, userId));
    return again!;
  }
  await db()
    .insert(schema.portfolioSections)
    .values(
      DEFAULT_SECTIONS.map((s, i) => ({
        portfolioId: created.id,
        type: s.type,
        title: s.title,
        // Experience starts hidden: we have no data for it until the user adds some.
        visible: s.type !== "experience",
        displayOrder: i,
        content: {},
      })),
    );
  return created;
}

export async function getPortfolioWithSections(userId: string): Promise<{ portfolio: Portfolio; sections: PortfolioSection[] }> {
  const portfolio = await ensurePortfolio(userId);
  const sections = await db()
    .select()
    .from(schema.portfolioSections)
    .where(eq(schema.portfolioSections.portfolioId, portfolio.id))
    .orderBy(asc(schema.portfolioSections.displayOrder));
  return { portfolio, sections };
}

export async function updatePortfolio(user: User, input: PortfolioUpdate) {
  const { portfolio } = await getPortfolioWithSections(user.id);

  if (input.username && input.username.toLowerCase() !== user.username.toLowerCase()) {
    const [taken] = await db()
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(sql`lower(${schema.users.username}) = lower(${input.username})`);
    if (taken && taken.id !== user.id) throw new ApiError(409, "username_taken", "That username is already taken");
  }

  await db().transaction(async (tx) => {
    const userFields = {
      ...(input.username !== undefined && { username: input.username }),
      ...(input.name !== undefined && { name: input.name }),
      ...(input.headline !== undefined && { headline: input.headline }),
      ...(input.bio !== undefined && { bio: input.bio }),
      ...(input.location !== undefined && { location: input.location }),
      ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl }),
    };
    if (Object.keys(userFields).length) await tx.update(schema.users).set(userFields).where(eq(schema.users.id, user.id));

    const portfolioFields = {
      ...(input.theme !== undefined && { theme: input.theme }),
      ...(input.accentColor !== undefined && { accentColor: input.accentColor }),
      ...(input.seoTitle !== undefined && { seoTitle: input.seoTitle }),
      ...(input.seoDescription !== undefined && { seoDescription: input.seoDescription }),
      ...(input.contactEmail !== undefined && { contactEmail: input.contactEmail }),
      ...(input.socialLinks !== undefined && { socialLinks: input.socialLinks }),
    };
    if (Object.keys(portfolioFields).length) {
      await tx.update(schema.portfolios).set(portfolioFields).where(eq(schema.portfolios.id, portfolio.id));
    }

    if (input.sections) {
      // Replace the section list atomically; order = array order.
      const existing = await tx
        .select({ id: schema.portfolioSections.id })
        .from(schema.portfolioSections)
        .where(eq(schema.portfolioSections.portfolioId, portfolio.id));
      const existingIds = new Set(existing.map((e) => e.id));
      const keep = new Set<string>();
      for (const [i, s] of input.sections.entries()) {
        const values = { type: s.type, title: s.title, content: s.content, visible: s.visible, displayOrder: i };
        if (s.id && existingIds.has(s.id)) {
          keep.add(s.id);
          await tx
            .update(schema.portfolioSections)
            .set(values)
            .where(and(eq(schema.portfolioSections.id, s.id), eq(schema.portfolioSections.portfolioId, portfolio.id)));
        } else {
          await tx.insert(schema.portfolioSections).values({ ...values, portfolioId: portfolio.id });
        }
      }
      for (const id of existingIds) {
        if (!keep.has(id)) await tx.delete(schema.portfolioSections).where(eq(schema.portfolioSections.id, id));
      }
    }
  });
  // The old username's cached page must disappear too.
  await invalidatePublicPortfolio(user.id, [user.username]);
  return getPortfolioWithSections(user.id);
}

export async function setPortfolioPublished(userId: string, published: boolean) {
  const portfolio = await ensurePortfolio(userId);
  const [row] = await db()
    .update(schema.portfolios)
    .set({ published, publishedAt: published ? (portfolio.publishedAt ?? new Date()) : portfolio.publishedAt })
    .where(eq(schema.portfolios.id, portfolio.id))
    .returning();
  await invalidatePublicPortfolio(userId);
  return row!;
}
