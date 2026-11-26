import { authed, ok, ApiError } from "@/lib/http";
import { UploadError, MAX_UPLOAD_BYTES } from "@/lib/storage";
import { saveUpload } from "@/services/upload.service";

/** Multipart image upload: fields `file` and `kind` ("screenshot" | "avatar"). */
export const POST = authed(
  async (req, { user }) => {
    const length = Number(req.headers.get("content-length") ?? 0);
    if (length > MAX_UPLOAD_BYTES + 64 * 1024) throw new ApiError(413, "too_large", "Images must be 5 MB or smaller");
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    const kind = form?.get("kind") === "avatar" ? "avatar" : "screenshot";
    if (!(file instanceof File)) throw new ApiError(400, "no_file", "Choose an image to upload");
    try {
      const url = await saveUpload(user.id, new Uint8Array(await file.arrayBuffer()), kind);
      return ok({ url }, { status: 201 });
    } catch (err) {
      if (err instanceof UploadError) throw new ApiError(400, "upload_rejected", err.message);
      throw err;
    }
  },
  { rateLimit: { limit: 30, windowMs: 10 * 60 * 1000, key: "upload" } },
);
