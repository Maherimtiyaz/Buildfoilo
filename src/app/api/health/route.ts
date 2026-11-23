import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { features } from "@/lib/env";

export async function GET() {
  try {
    await db().execute(sql`select 1`);
    return NextResponse.json({
      ok: true,
      integrations: { github: features.github(), ai: features.ai(), inngest: features.inngest(), storage: features.supabaseStorage() ? "supabase" : "local" },
    });
  } catch {
    return NextResponse.json({ ok: false }, { status: 503 });
  }
}
