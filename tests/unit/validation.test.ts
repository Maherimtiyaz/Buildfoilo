import { describe, expect, it } from "vitest";
import { usernameSchema, portfolioUpdateSchema, projectUpdateSchema } from "@/schemas";
import { isSafeHttpUrl, safeRedirectPath, safeHref } from "@/lib/validation/url";

describe("usernameSchema", () => {
  it.each(["ada", "ada-lovelace", "A1b2", "x".repeat(39)])("accepts %s", (u) => expect(usernameSchema.safeParse(u).success).toBe(true));
  it.each(["ab", "-ada", "ada-", "ada--l", "ada_l", "ada l", "x".repeat(40), "dashboard", "API", "settings", "<script>"])("rejects %s", (u) =>
    expect(usernameSchema.safeParse(u).success).toBe(false),
  );
});

describe("URL safety", () => {
  it("only allows absolute http(s) URLs without credentials", () => {
    expect(isSafeHttpUrl("https://example.com/a")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,hi")).toBe(false);
    expect(isSafeHttpUrl("https://user:pw@example.com")).toBe(false);
    expect(isSafeHttpUrl("/relative")).toBe(false);
    expect(safeHref("JAVASCRIPT:alert(1)")).toBeNull();
  });

  it("only allows same-site redirect paths", () => {
    expect(safeRedirectPath("/dashboard/projects")).toBe("/dashboard/projects");
    expect(safeRedirectPath("//evil.com")).toBe("/dashboard");
    expect(safeRedirectPath("https://evil.com")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.com")).toBe("/dashboard");
  });
});

describe("portfolio content validation", () => {
  it("validates theme, accent color, links and sections", () => {
    expect(portfolioUpdateSchema.safeParse({ theme: "dark", accentColor: "#7c5cff", socialLinks: { github: "https://github.com/x" } }).success).toBe(true);
    expect(portfolioUpdateSchema.safeParse({ accentColor: "red" }).success).toBe(false);
    expect(portfolioUpdateSchema.safeParse({ theme: "neon" }).success).toBe(false);
    expect(portfolioUpdateSchema.safeParse({ socialLinks: { x: "javascript:alert(1)" } }).success).toBe(false);
    expect(portfolioUpdateSchema.safeParse({ sections: [{ type: "about", title: "About", content: { body: "Hi" }, visible: true }] }).success).toBe(true);
    expect(portfolioUpdateSchema.safeParse({ sections: [{ type: "evil", title: null, content: {}, visible: true }] }).success).toBe(false);
  });

  it("rejects unsafe project links", () => {
    expect(projectUpdateSchema.safeParse({ liveUrl: "javascript:alert(1)" }).success).toBe(false);
    expect(projectUpdateSchema.safeParse({ liveUrl: "https://demo.app" }).success).toBe(true);
  });
});

import { isAllowedImageUrl } from "@/lib/validation/url";
import { screenshotSchema } from "@/schemas";

describe("image URL allow-list", () => {
  it("accepts only our uploads, Supabase public storage and GitHub avatars", () => {
    expect(isAllowedImageUrl("/uploads/abc-123/screenshot-x_Y.png")).toBe(true);
    expect(isAllowedImageUrl("https://abcd.supabase.co/storage/v1/object/public/buildfolio/u/x.png")).toBe(true);
    expect(isAllowedImageUrl("https://avatars.githubusercontent.com/u/1?v=4")).toBe(true);
    expect(isAllowedImageUrl("https://tracker.example.com/pixel.gif")).toBe(false);
    expect(isAllowedImageUrl("http://avatars.githubusercontent.com/u/1")).toBe(false);
    expect(isAllowedImageUrl("/uploads/../../etc/passwd")).toBe(false);
    expect(isAllowedImageUrl("javascript:alert(1)")).toBe(false);
    expect(screenshotSchema.safeParse({ url: "https://evil.example/x.png", alt: "" }).success).toBe(false);
  });
});
