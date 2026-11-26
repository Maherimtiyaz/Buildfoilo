import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

/**
 * Serves images from the local storage driver (development / self-hosted
 * without Supabase). `next start` only serves files that existed in public/
 * at build time, so uploads written afterwards need a route. Strictly
 * validated: a UUID directory and a generated filename, WebP only.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string; file: string }> }) {
  const { userId, file } = await params;
  if (!/^[0-9a-f-]{36}$/.test(userId) || !/^(screenshot|avatar)-[A-Za-z0-9_-]{8,40}\.webp$/.test(file)) {
    return new NextResponse(null, { status: 404 });
  }
  try {
    const data = await readFile(path.join(process.cwd(), "public", "uploads", userId, file));
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": "image/webp",
        // Filenames are random and immutable.
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse(null, { status: 404 });
  }
}
