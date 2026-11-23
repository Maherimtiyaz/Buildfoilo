import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { getPortfolioWithSections } from "@/services/portfolio.service";
import { listProjects } from "@/services/project.service";
import { PageHeader } from "@/components/dashboard/page-header";
import { PortfolioEditor } from "@/components/portfolio/portfolio-editor";

export const metadata: Metadata = { title: "Portfolio Editor" };

export default async function PortfolioEditorPage() {
  const user = await requireUser();
  const [{ portfolio, sections }, projects] = await Promise.all([getPortfolioWithSections(user.id), listProjects(user.id)]);
  return (
    <>
      <PageHeader title="Portfolio Editor" description="Customize how your public portfolio looks and what it shows. Changes save automatically." />
      <PortfolioEditor
        appUrl={env().APP_URL}
        initial={{
          username: user.username,
          name: user.name ?? user.username,
          headline: user.headline,
          bio: user.bio,
          location: user.location,
          avatarUrl: user.avatarUrl,
          theme: portfolio.theme === "light" ? "light" : "dark",
          accentColor: portfolio.accentColor,
          seoTitle: portfolio.seoTitle,
          seoDescription: portfolio.seoDescription,
          contactEmail: portfolio.contactEmail,
          socialLinks: portfolio.socialLinks,
          sections: sections.map((s) => ({ id: s.id, type: s.type as never, title: s.title, content: s.content, visible: s.visible })),
        }}
        published={portfolio.published}
        projects={projects.map((p) => ({ id: p.id, title: p.title, featured: p.featured, published: p.published, hidden: p.hidden, isDemo: p.repository?.isDemo ?? false }))}
      />
    </>
  );
}
