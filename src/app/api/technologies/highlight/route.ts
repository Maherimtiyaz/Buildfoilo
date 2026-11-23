import { z } from "zod";
import { authed, ok, parseJson } from "@/lib/http";
import { setHighlightedTechnologies } from "@/services/technology.service";

const body = z.object({ names: z.array(z.string().trim().min(1).max(60)).max(40) });

export const POST = authed(async (req, { user }) => {
  const { names } = await parseJson(req, body);
  await setHighlightedTechnologies(user.id, names);
  return ok({ highlighted: names });
});
