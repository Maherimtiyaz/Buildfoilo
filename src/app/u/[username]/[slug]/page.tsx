import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { resolveFormerUsername } from "@/services/portfolio.service";
import { ArrowLeft, ExternalLink, Scale, Star, Tag } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { usernameSchema } from "@/schemas";
import { getPublicProject } from "@/services/public-portfolio.service";
import { Markdown } from "@/components/ui/markdown";
import { GitHubIcon } from "@/components/ui/icons";
import { ViewBeacon } from "@/components/public/view-beacon";
import { portfolioThemeProps } from "@/components/public/theme";
import { PoweredBy, PreviewBanner } from "@/components/public/public-header";
import { safeHref } from "@/lib/validation/url";
import { formatDate } from "@/lib/utils";

type Props = { params: Promise<{ username: string; slug: string }> };

async function load(username: string, slug: string) {
  if (!usernameSchema.safeParse(username).success || !/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  const viewer = await getCurrentUser();
  return getPublicProject(username, slug, viewer?.id ?? null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username, slug } = await params;
  const data = await load(username, slug);
  if (!data) return { title: "Project not found", robots: { index: false } };
  const name = data.user.name ?? data.user.username;
  const title = `${data.project.title} — ${name}`;
  const description = data.project.shortDescription ?? `A project by ${name}.`;
  const url = `${env().APP_URL}/@${data.user.username}/${data.project.slug}`;
  const indexable = data.portfolio.published && data.project.published && !data.project.hidden;
  const image = data.project.screenshots[0]?.url;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { type: "article", title, description, url, ...(image && safeHref(image.startsWith("/") ? `${env().APP_URL}${image}` : image) ? { images: [image] } : {}) },
    twitter: { card: "summary_large_image", title, description },
  };
}

const RELEASE_GROUPS = [
  ["features", "New features"],
  ["improvements", "Improvements"],
  ["fixes", "Bug fixes"],
] as const;

export default async function PublicProjectPage({ params }: Props) {
  const { username, slug } = await params;
  const data = await load(username, slug);
  if (!data) {
    // Renamed account: send old links to the new address.
    const former = usernameSchema.safeParse(username).success ? await resolveFormerUsername(username) : null;
    if (former) permanentRedirect(`/@${former}/${slug}`);
    notFound();
  }
  const { project, user, portfolio } = data;
  const name = user.name ?? user.username;
  const theme = portfolioThemeProps(portfolio.theme, portfolio.accentColor);
  const sections = project.content.sections.filter((s) => s.visible && s.body.trim());
  const github = safeHref(project.githubUrl);
  const live = safeHref(project.liveUrl);
  const highlighted = data.technologies.filter((t) => t.highlighted).map((t) => t.name);

  return (
    <div {...theme} className={`${theme.className} min-h-screen`}>
      {data.isOwner && (!portfolio.published || !project.published) && <PreviewBanner published={false} username={user.username} />}
      {portfolio.published && project.published && !data.isOwner && <ViewBeacon username={user.username} projectSlug={project.slug} />}
      <header className="mx-auto flex max-w-4xl items-center justify-between px-5 py-6">
        <Link href={`/@${user.username}`} className="inline-flex items-center gap-2 text-sm text-fg-muted hover:text-fg"><ArrowLeft className="size-4" /> {name}</Link>
      </header>

      <main className="mx-auto max-w-4xl px-5 pb-24">
        <article>
          <header className="py-12 md:py-16">
            <div className="flex flex-wrap items-center gap-2">
              {project.featured && <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-text"><Star className="size-3 fill-current" /> Featured project</span>}
              {data.isDemo && <span className="rounded border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-fg-subtle">Sample data</span>}
            </div>
            <h1 className="mt-3 font-serif text-5xl leading-[1.05] tracking-tight md:text-6xl">{project.title}</h1>
            {project.shortDescription && <p className="mt-5 max-w-2xl text-xl leading-relaxed text-fg-muted">{project.shortDescription}</p>}
            <div className="mt-8 flex flex-wrap gap-3">
              {live && <a href={live} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg hover:opacity-90"><ExternalLink className="size-4" /> Live demo</a>}
              {github && <a href={github} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-full border border-border px-5 py-2.5 text-sm hover:border-accent"><GitHubIcon className="size-4" /> Source on GitHub</a>}
            </div>
            <dl className="mt-10 grid gap-6 border-y border-border py-6 text-sm sm:grid-cols-3">
              <div>
                <dt className="text-fg-subtle">Stack</dt>
                <dd className="mt-2 flex flex-wrap gap-1.5">
                  {data.technologies.length ? data.technologies.slice(0, 12).map((t) => (
                    <span key={t.name} className={`rounded-md px-2 py-0.5 text-xs ${highlighted.includes(t.name) ? "bg-accent-soft text-fg" : "bg-surface-2 text-fg-muted"}`}>{t.name}</span>
                  )) : "—"}
                </dd>
              </div>
              {data.repository?.primaryLanguage && (
                <div><dt className="text-fg-subtle">Primary language</dt><dd className="mt-2">{data.repository.primaryLanguage}</dd></div>
              )}
              {data.repository?.license && (
                <div><dt className="text-fg-subtle">License</dt><dd className="mt-2 inline-flex items-center gap-1.5"><Scale className="size-3.5" /> {data.repository.license}</dd></div>
              )}
            </dl>
          </header>

          {project.screenshots.length > 0 && (
            <div className="mb-16 grid gap-4 sm:grid-cols-2">
              {project.screenshots.map((s, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- user screenshots
                <img key={s.url} src={s.url} alt={s.alt || `${project.title} screenshot ${i + 1}`} className={`w-full rounded-xl border border-border bg-surface object-cover ${i === 0 ? "sm:col-span-2" : ""}`} loading={i === 0 ? "eager" : "lazy"} />
              ))}
            </div>
          )}

          <div className="space-y-14">
            {sections.map((s) => (
              <section key={s.id} aria-labelledby={`sec-${s.id}`} className="grid gap-4 md:grid-cols-[200px_1fr] md:gap-10">
                <h2 id={`sec-${s.id}`} className="font-mono text-xs uppercase tracking-[0.18em] text-fg-subtle md:pt-1.5">{s.title}</h2>
                <Markdown className="text-[17px]">{s.body}</Markdown>
              </section>
            ))}
            {sections.length === 0 && <p className="text-fg-muted">The case study for this project hasn&apos;t been written yet.</p>}
          </div>
        </article>

        {data.releaseNotes.length > 0 && (
          <section aria-labelledby="releases" className="mt-24">
            <h2 id="releases" className="mb-8 flex items-center gap-4 font-mono text-xs uppercase tracking-[0.2em] text-fg-subtle">Release notes <span className="h-px flex-1 bg-border" /></h2>
            <ol className="space-y-10">
              {data.releaseNotes.map((n) => (
                <li key={n.id} className="grid gap-3 md:grid-cols-[200px_1fr] md:gap-10">
                  <div>
                    <p className="inline-flex items-center gap-1.5 font-mono text-sm"><Tag className="size-3.5 text-accent-text" /> {n.version}</p>
                    <p className="mt-1 text-xs text-fg-subtle">{formatDate(n.releaseDate)}</p>
                  </div>
                  <div>
                    <h3 className="font-semibold">{n.title}</h3>
                    {n.content.summary && <p className="mt-2 text-fg-muted">{n.content.summary}</p>}
                    {n.content.breakingChanges.length > 0 && (
                      <div className="mt-4 rounded-lg border border-danger/30 bg-danger-soft p-3">
                        <p className="text-xs font-semibold uppercase tracking-wider text-danger">Breaking changes</p>
                        <ul className="mt-1.5 list-disc pl-5 text-sm text-fg-muted">{n.content.breakingChanges.map((b) => <li key={b.text}>{b.text}</li>)}</ul>
                      </div>
                    )}
                    {RELEASE_GROUPS.map(([key, label]) =>
                      n.content[key].length ? (
                        <div key={key} className="mt-4">
                          <p className="text-xs font-semibold uppercase tracking-wider text-fg-subtle">{label}</p>
                          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm text-fg-muted marker:text-accent">{n.content[key].map((x) => <li key={x}>{x}</li>)}</ul>
                        </div>
                      ) : null,
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-4xl flex-col gap-3 px-5 py-8 text-sm text-fg-subtle sm:flex-row sm:items-center sm:justify-between">
          <Link href={`/@${user.username}`} className="hover:text-fg">← All projects by {name}</Link>
          <PoweredBy />
        </div>
      </footer>
    </div>
  );
}
