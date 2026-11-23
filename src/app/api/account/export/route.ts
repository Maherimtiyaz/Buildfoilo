import { NextResponse } from "next/server";
import { authed, notFound } from "@/lib/http";
import { exportUserData } from "@/services/account.service";

/** Download everything Buildfolio stores about you (no credentials). */
export const GET = authed(
  async (_req, { user }) => {
    const data = await exportUserData(user.id);
    if (!data) throw notFound("Account");
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="buildfolio-${user.username}-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  },
  { rateLimit: { limit: 10, windowMs: 60 * 60 * 1000, key: "export" } },
);
