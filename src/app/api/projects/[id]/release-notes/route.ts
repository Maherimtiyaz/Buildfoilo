import { authed, ok, notFound, ApiError } from "@/lib/http";
import { getProjectForUser } from "@/services/project.service";
import { listReleaseNotes } from "@/services/release.service";
import { enqueue } from "@/jobs/dispatch";

export const GET = authed<{ id: string }>(async (_req, { user, params }) => {
  return ok({ notes: await listReleaseNotes(user.id, params.id) });
});

/** Draft release notes from GitHub releases (background job). */
export const POST = authed<{ id: string }>(
  async (_req, { user, params }) => {
    const project = await getProjectForUser(user.id, params.id);
    if (!project) throw notFound("Project");
    if (!project.repositoryId) throw new ApiError(409, "no_repository", "This project isn't linked to a repository");
    if (!project.releases.length) throw new ApiError(409, "no_releases", "This repository has no GitHub releases yet");
    const job = await enqueue({
      userId: user.id,
      type: "generate_release_notes",
      idempotencyKey: `release-notes:${project.id}`,
      payload: { projectId: project.id },
    });
    return ok({ job }, { status: 202 });
  },
  { rateLimit: { limit: 20, windowMs: 60 * 60 * 1000, key: "release-notes" } },
);

// Without Inngest, jobs run after the response within this function invocation.
export const maxDuration = 300;
