import { z } from "zod";
import { authed, ok, parseJson, notFound, ApiError } from "@/lib/http";
import { SECTION_KINDS, TONES } from "@/schemas";
import { getProjectForUser } from "@/services/project.service";
import { regenerateSection } from "@/services/analysis.service";
import { AiError } from "@/lib/ai/claude";
import { consumeSectionRewrite } from "@/services/ai-quota.service";

const body = z.object({
  sectionId: z.string().min(1).max(64),
  kind: z.enum(SECTION_KINDS),
  title: z.string().max(120),
  currentBody: z.string().max(20_000),
  tone: z.enum(TONES),
});

/** Returns a suggested replacement; the editor decides whether to apply it. */
export const POST = authed<{ id: string }>(
  async (req, { user, params }) => {
    const input = await parseJson(req, body);
    const project = await getProjectForUser(user.id, params.id);
    if (!project) throw notFound("Project");
    if (!project.repositoryId) throw new ApiError(409, "no_repository", "This project isn't linked to a repository");
    await consumeSectionRewrite(user.id);
    try {
      const suggestion = await regenerateSection({ repositoryId: project.repositoryId, ...input });
      return ok({ sectionId: input.sectionId, ...suggestion });
    } catch (err) {
      if (err instanceof AiError) throw new ApiError(err.code === "rate_limited" ? 429 : 502, err.code, err.message);
      throw err;
    }
  },
  { rateLimit: { limit: 40, windowMs: 60 * 60 * 1000, key: "section-regen" } },
);
