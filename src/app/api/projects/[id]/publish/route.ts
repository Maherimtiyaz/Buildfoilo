import { z } from "zod";
import { authed, ok, parseJson } from "@/lib/http";
import { setProjectPublished } from "@/services/project.service";

const body = z.object({ published: z.boolean() });

export const POST = authed<{ id: string }>(async (req, { user, params }) => {
  const { published } = await parseJson(req, body);
  const project = await setProjectPublished(user.id, params.id, published);
  return ok({ id: project.id, published: project.published });
});
