
/** Fictional sample portfolios used to illustrate layouts. Always labelled. */
const EXAMPLES = [
  { name: "Ada Okafor", handle: "ada-builds", headline: "Backend engineer · distributed systems", accent: "#8b6cff", text: "#a993ff", theme: "dark", projects: ["Event-sourced ledger", "Rate limiter in Go", "Postgres logical replication tool"], stack: ["Go", "PostgreSQL", "Kafka", "Kubernetes"] },
  { name: "Mateo Ruiz", handle: "mateo-ui", headline: "Frontend engineer · design systems", accent: "#f97316", text: "#9a3412", theme: "light", projects: ["Accessible component library", "Figma token sync", "Motion playground"], stack: ["TypeScript", "React", "Storybook", "Playwright"] },
  { name: "Lin Wei", handle: "linwei-ml", headline: "ML engineer · retrieval & evaluation", accent: "#10b981", text: "#34d399", theme: "dark", projects: ["Eval harness for RAG", "Embedding cache service", "Notebook-to-API toolkit"], stack: ["Python", "FastAPI", "PyTorch", "Redis"] },
];

export function ExamplePortfolios() {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {EXAMPLES.map((e) => {
        const dark = e.theme === "dark";
        return (
          <article
            key={e.handle}
            className="overflow-hidden rounded-2xl border border-border shadow-card"
            style={{ background: dark ? "#0d0d12" : "#fbfbf9", color: dark ? "#f2f2f7" : "#16161c" }}
          >
            <div className="flex items-center justify-between border-b px-4 py-2.5" style={{ borderColor: dark ? "#25252f" : "#e6e6e0" }}>
              <span className="font-mono text-[11px] opacity-80">/@{e.handle}</span>
              <span className="rounded-md border px-2 py-0.5 text-xs" style={{ borderColor: dark ? "#33333f" : "#d6d6cf" }}>Sample portfolio</span>
            </div>
            <div className="p-6">
              <div className="size-11 rounded-full" style={{ background: `linear-gradient(135deg, ${e.accent}, ${e.accent}55)` }} />
              <h3 className="mt-4 font-serif text-3xl leading-tight">{e.name}</h3>
              <p className="mt-1 text-sm opacity-80">{e.headline}</p>
              <div className="mt-6 space-y-2">
                {e.projects.map((p, i) => (
                  <div key={p} className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-sm" style={{ borderColor: dark ? "#25252f" : "#e6e6e0" }}>
                    <span>{p}</span>
                    {i === 0 && <span className="text-[11px] font-medium" style={{ color: e.text }}>Featured</span>}
                  </div>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {e.stack.map((s) => (
                  <span key={s} className="rounded-md px-2 py-0.5 text-[11.5px]" style={{ background: `${e.accent}1f`, color: e.text }}>{s}</span>
                ))}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
