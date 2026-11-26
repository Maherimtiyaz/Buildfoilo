import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { processImage, UploadError } from "@/lib/storage";

const solid = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: { r: 120, g: 80, b: 200 } } });

describe("S4: upload processing", () => {
  it("downsizes large screenshots to WebP within 1920px", async () => {
    const input = await solid(4000, 2500).png().toBuffer();
    const out = await processImage(input, "screenshot");
    const meta = await sharp(out).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(1920);
    expect(meta.height).toBe(1200);
    expect(out.byteLength).toBeLessThan(input.byteLength);
  });

  it("never upscales small images and makes avatars 512px squares", async () => {
    const small = await processImage(await solid(800, 600).png().toBuffer(), "screenshot");
    expect((await sharp(small).metadata()).width).toBe(800);
    const avatar = await sharp(await processImage(await solid(1200, 900).jpeg().toBuffer(), "avatar")).metadata();
    expect([avatar.width, avatar.height]).toEqual([512, 512]);
  });

  it("strips EXIF metadata, including GPS location", async () => {
    const withGps = await solid(640, 480)
      .jpeg()
      .withExif({ IFD0: { Copyright: "Someone", Artist: "Camera owner" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" } })
      .toBuffer();
    expect((await sharp(withGps).metadata()).exif).toBeDefined();
    const out = await sharp(await processImage(withGps, "screenshot")).metadata();
    expect(out.exif).toBeUndefined();
  });

  it("rejects non-images, SVG and corrupt files", async () => {
    await expect(processImage(new TextEncoder().encode("<svg onload=alert(1)>"), "screenshot")).rejects.toBeInstanceOf(UploadError);
    const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    await expect(processImage(fakePng, "screenshot")).rejects.toThrow(/couldn't be processed/);
  });
});
