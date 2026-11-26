import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { resolveFormerUsername } from "@/services/portfolio.service";
import { ArrowUpRight, ExternalLink, Mail, MapPin, Star } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { usernameSchema, TECH_CATEGORIES, TECH_CATEGORY_LABELS } from "@/schemas";
import { getPublicPortfolio, type PublicPortfolio } from "@/services/public-portfolio.service";
import { Markdown } from "@/components/ui/markdown";
import { GitHubIcon, LinkedInIcon, XIcon } from "@/components/ui/icons";
import { ContributionCalendar } from "@/components/charts/contribution-calendar";
import { ViewBeacon } from "@/components/public/view-beacon";
import { portfolioThemeProps } from "@/components/public/theme";
import { PoweredBy, PreviewBanner } from "@/components/public/public-header";
import { safeHref } from "@/lib/validation/url";
import { initials } from "@/lib/utils";

type Props = { params: Promise<{ username: string }>; searchParams: Promise<{ preview?: string }> };

async function load(username: string) {
  if (!usernameSchema.safeParse(username).success) return null;
  const viewer = await getCurrentUser();
  return getPublicPortfolio(username, viewer?.id ?? null);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  const data = await load(username);
  if (!data) return { title: "Portfolio not found", robots: { index: false } };
  const name = data.user.name ?? data.user.username;
  const title = data.portfolio.seoTitle || `${name} — ${data.user.headline ?? "Developer portfolio"}`;
  const description = data.portfolio.seoDescription || data.user.bio?.slice(0, 160) || `Projects and engineering work by ${name}.`;
  const url = `${env().APP_URL}/@${data.user.username}`;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: data.portfolio.published ? { index: true, follow: true } : { index: false, follow: false },
    openGraph: { type: "profile", title, description, url, username: data.user.username, siteName: "Buildfolio" },
    twitter: { card: "summary_large_image", title, description },
  };
}

function Socials({ data }: { data: PublicPortfolio }) {
  const links = data.portfolio.socialLinks;
  const github = safeHref(links.github) ?? (data.user.githubUsername ? `https://github.com/${data.user.githubUsername}` : null);
  const items = [
    github && { href: github, label: "GitHub", icon: <GitHubIcon className="size-4" /> },
    safeHref(links.linkedin) && { href: safeHref(links.linkedin)!, label: "LinkedIn", icon: <LinkedInIcon className="size-4" /> },
    safeHref(links.x) && { href: safeHref(links.x)!, label: "X", icon: <XIcon className="size-4" /> },
    safeHref(links.mastodon) && { href: safeHref(links.mastodon)!, label: "Mastodon", icon: <ExternalLink className="size-4" /> },
    safeHref(links.website) && { href: safeHref(links.website)!, label: "Website", icon: <ArrowUpRight className="size-4" /> },
  ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode }[];
  if (!items.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {items.map((i) => (
        <li key={i.label}>
          <a href={i.href} target="_blank" rel="noopener noreferrer me" className="inline-flex items-center gap-2 rounded-full border border-border px-3.5 py-1.5 text-sm text-fg-muted transition-colors hover:border-accent hover:text-fg">
            {i.icon} {i.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

function SectionHeading({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="mb-8 flex items-center gap-4 font-mono text-xs uppercase tracking-[0.2em] text-fg-subtle">
      {children}
      <span className="h-px flex-1 bg-border" />
    </h2>
  );
}

type Project = PublicPortfolio["projects"][number];

function ProjectCard({ p, username, large }: { p: Project; username: string; large?: boolean }) {
  const shot = p.screenshots[0];
  return (
    <Link
      href={`/@${username}/${p.slug}`}
      className={`group flex flex-col overflow-hidden rounded-2xl border border-border bg-bg-elevated transition-all hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-[0_20px_60px_-30px_var(--accent)] ${large ? "md:flex-row" : ""}`}
    >
      {shot && (
        // eslint-disable-next-line @next/next/no-img-element -- user screenshots
        <img src={shot.url} alt={shot.alt || ""} className={`bg-surface object-cover ${large ? "aspect-video md:aspect-auto md:w-1/2" : "aspect-video w-full"}`} loading="lazy" />
      )}
      <div className={`flex flex-1 flex-col p-6 ${large ? "md:p-8" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          {p.featured && <span className="inline-flex items-center gap-1 text-xs font-medium text-accent-text"><Star className="size-3 fill-current" /> Featured</span>}
          {p.isDemo && <span className="rounded border border-border px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-fg-subtle">Sample data</span>}
        </div>
        <h3 className={`mt-2 font-semibold tracking-tight group-hover:text-accent-text ${large ? "text-2xl md:text-3xl" : "text-lg"}`}>{p.title}</h3>
        {p.shortDescription && <p className={`mt-2 text-fg-muted ${large ? "text-base" : "line-clamp-3 text-sm"}`}>{p.shortDescription}</p>}
        <div className="mt-auto pt-5">
          <div className="flex flex-wrap gap-1.5">
            {p.technologies.slice(0, large ? 8 : 5).map((t) => <span key={t} className="rounded-md bg-surface-2 px-2 py-0.5 text-xs text-fg-muted">{t}</span>)}
          </div>
          <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-accent-text">Read case study <ArrowUpRight className="size-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></span>
        </div>
      </div>
    </Link>
  );
}

export default async function PublicPortfolioPage({ params, searchParams }: Props) {
  const { username } = await params;
  const { preview } = await searchParams;
  const data = await load(username);
  if (!data) {
    // Renamed account: send old links to the new address.
    const former = usernameSchema.safeParse(username).success ? await resolveFormerUsername(username) : null;
    if (former) permanentRedirect(`/@${former}`);
    notFound();
  }

  const name = data.user.name ?? data.user.username;
  const theme = portfolioThemeProps(data.portfolio.theme, data.portfolio.accentColor);
  const visible = data.sections.filter((s) => s.visible);
  const featured = data.projects.filter((p) => p.featured);
  const featuredVisible = visible.some((s) => s.type === "featured");
  const rest = featuredVisible ? data.projects.filter((p) => !p.featured) : data.projects;
  const highlightedTech = new Set(data.stack.highlighted.map((t) => t.name));
  const contactEmail = data.portfolio.contactEmail;
  const links = data.portfolio.socialLinks;
  const hasContact = Boolean(contactEmail || data.user.githubUsername || Object.values(links).some((v) => safeHref(v)));
  const showBanner = data.isOwner && (preview === "1" || !data.portfolio.published);

  const render = (s: PublicPortfolio["sections"][number]) => {
    const title = s.title ?? undefined;
    switch (s.type) {
      case "about":
        if (!s.content.body?.trim()) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`}>
            <SectionHeading id={`s-${s.id}`}>{title ?? "About"}</SectionHeading>
            <Markdown className="max-w-3xl text-lg">{s.content.body}</Markdown>
          </section>
        );
      case "featured":
        if (!featured.length) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`} id="work">
            <SectionHeading id={`s-${s.id}`}>{title ?? "Featured work"}</SectionHeading>
            <div className="space-y-6">{featured.map((p) => <ProjectCard key={p.id} p={p} username={data.user.username} large />)}</div>
          </section>
        );
      case "projects":
        if (!rest.length) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`} id={featured.length ? undefined : "work"}>
            <SectionHeading id={`s-${s.id}`}>{title ?? "Projects"}</SectionHeading>
            <div className="grid gap-5 md:grid-cols-2">{rest.map((p) => <ProjectCard key={p.id} p={p} username={data.user.username} />)}</div>
          </section>
        );
      case "stack": {
        const cats = TECH_CATEGORIES.filter((c) => data.stack.byCategory[c]?.length);
        if (!cats.length) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`}>
            <SectionHeading id={`s-${s.id}`}>{title ?? "Technology"}</SectionHeading>
            <div className="grid gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {cats.map((c) => (
                <div key={c}>
                  <h3 className="text-sm font-medium text-fg">{TECH_CATEGORY_LABELS[c]}</h3>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {[...data.stack.byCategory[c]!].sort((a, b) => Number(highlightedTech.has(b.name)) - Number(highlightedTech.has(a.name))).map((t) => (
                      <li key={t.name} className={`rounded-md border px-2.5 py-1 text-sm ${highlightedTech.has(t.name) ? "border-accent/50 bg-accent-soft text-fg" : "border-border text-fg-muted"}`}>
                        {t.name}
                        <span className="ml-1.5 text-xs text-fg-subtle">{t.projects.length}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="mt-6 text-xs text-fg-subtle">Numbers show how many published projects use each technology.</p>
          </section>
        );
      }
      case "contributions":
        if (!data.highlights.length) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`}>
            <SectionHeading id={`s-${s.id}`}>{title ?? "Highlights"}</SectionHeading>
            <ul className="grid gap-4 md:grid-cols-2">
              {data.highlights.map((h) => <li key={h} className="rounded-xl border border-border bg-bg-elevated p-5 text-fg-muted">{h}</li>)}
            </ul>
            <p className="mt-4 text-xs text-fg-subtle">From public GitHub activity in the last 12 months{data.contributions.meta.hasDemoData ? " (includes sample data)" : ""}.</p>
          </section>
        );
      case "activity":
        if (!data.contributions.calendar.length && !data.contributions.recentlyMaintained.length) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`}>
            <SectionHeading id={`s-${s.id}`}>{title ?? "GitHub activity"}</SectionHeading>
            {data.contributions.calendar.length > 0 && (
              <div className="rounded-2xl border border-border bg-bg-elevated p-5"><ContributionCalendar days={data.contributions.calendar} /></div>
            )}
            {data.contributions.recentlyMaintained.length > 0 && (
              <div className="mt-5">
                <p className="text-sm text-fg-subtle">Recently maintained</p>
                <ul className="mt-2 flex flex-wrap gap-2">
                  {data.contributions.recentlyMaintained.map((r) => <li key={r.fullName} className="rounded-md bg-surface-2 px-2.5 py-1 font-mono text-xs text-fg-muted">{r.name}{r.isDemo ? " · sample" : ""}</li>)}
                </ul>
              </div>
            )}
          </section>
        );
      case "experience":
        if (!s.content.items?.length) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`}>
            <SectionHeading id={`s-${s.id}`}>{title ?? "Experience"}</SectionHeading>
            <ol className="space-y-8">
              {s.content.items.map((it, i) => (
                <li key={i} className="grid gap-1 md:grid-cols-[180px_1fr] md:gap-8">
                  <p className="text-sm text-fg-subtle">{it.period}</p>
                  <div>
                    <h3 className="font-semibold">{safeHref(it.url) ? <a href={safeHref(it.url)!} target="_blank" rel="noopener noreferrer" className="hover:text-accent-text">{it.title}</a> : it.title}</h3>
                    {it.subtitle && <p className="text-sm text-fg-muted">{it.subtitle}</p>}
                    {it.description && <Markdown className="mt-2 text-sm">{it.description}</Markdown>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        );
      case "custom":
        if (!s.content.body?.trim()) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`}>
            <SectionHeading id={`s-${s.id}`}>{title ?? "More"}</SectionHeading>
            <Markdown className="max-w-3xl">{s.content.body}</Markdown>
          </section>
        );
      case "contact":
        if (!hasContact) return null;
        return (
          <section key={s.id} aria-labelledby={`s-${s.id}`} id="contact">
            <SectionHeading id={`s-${s.id}`}>{title ?? "Contact"}</SectionHeading>
            <div className="rounded-3xl border border-border bg-bg-elevated p-8 md:p-12">
              <p className="font-serif text-4xl leading-tight md:text-5xl">Let&apos;s talk.</p>
              <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
                {contactEmail && (
                  <a href={`mailto:${contactEmail}`} className="inline-flex w-fit items-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-medium text-accent-fg hover:opacity-90">
                    <Mail className="size-4" /> {contactEmail}
                  </a>
                )}
                <Socials data={data} />
              </div>
            </div>
          </section>
        );
      default:
        return null;
    }
  };

  const rendered = visible.map(render).filter(Boolean);

  return (
    <div {...theme} className={`${theme.className} min-h-screen`}>
      {showBanner && <PreviewBanner published={data.portfolio.published} username={data.user.username} />}
      {data.portfolio.published && !data.isOwner && <ViewBeacon username={data.user.username} />}
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-6">
        <Link href={`/@${data.user.username}`} className="font-medium tracking-tight">{name}</Link>
        <nav className="flex gap-5 text-sm text-fg-muted" aria-label="Portfolio">
          {data.projects.length > 0 && <a href="#work" className="hover:text-fg">Work</a>}
          {hasContact && visible.some((s) => s.type === "contact") && <a href="#contact" className="hover:text-fg">Contact</a>}
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-5">
        <section className="relative py-16 md:py-24">
          <div className="pointer-events-none absolute -left-40 -top-20 size-[420px] rounded-full opacity-40 blur-3xl" style={{ background: "radial-gradient(circle, var(--accent-soft), transparent 70%)" }} aria-hidden />
          <div className="relative">
            {data.user.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element -- avatar from GitHub or uploads
              <img src={data.user.avatarUrl} alt={name} className="size-20 rounded-full border border-border object-cover md:size-24" />
            ) : (
              <span className="grid size-20 place-items-center rounded-full bg-accent-soft font-serif text-3xl text-accent-text md:size-24">{initials(name)}</span>
            )}
            <h1 className="mt-8 font-serif text-5xl leading-[1.02] tracking-tight md:text-7xl">{name}</h1>
            {data.user.headline && <p className="mt-4 text-xl text-fg-muted md:text-2xl">{data.user.headline}</p>}
            {data.user.bio && <p className="mt-6 max-w-2xl text-lg leading-relaxed text-fg-muted">{data.user.bio}</p>}
            <div className="mt-8 flex flex-wrap items-center gap-4">
              {data.user.location && <span className="inline-flex items-center gap-1.5 text-sm text-fg-subtle"><MapPin className="size-4" /> {data.user.location}</span>}
              <Socials data={data} />
            </div>
          </div>
        </section>

        <div className="space-y-24 pb-24">
          {rendered.length ? rendered : (
            <p className="rounded-2xl border border-dashed border-border p-10 text-center text-fg-muted">
              {data.isOwner ? "Nothing to show yet — publish some projects from your dashboard." : "This portfolio is still being put together. Check back soon."}
            </p>
          )}
        </div>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-8 text-sm text-fg-subtle sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} {name}</p>
          <PoweredBy />
        </div>
      </footer>
    </div>
  );
}
